using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

class VoskTranscribe {
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool SetDllDirectory(string path);

  [DllImport("libvosk.dll", CallingConvention = CallingConvention.Cdecl)]
  static extern IntPtr vosk_model_new(IntPtr modelPath);

  [DllImport("libvosk.dll", CallingConvention = CallingConvention.Cdecl)]
  static extern void vosk_model_free(IntPtr model);

  [DllImport("libvosk.dll", CallingConvention = CallingConvention.Cdecl)]
  static extern IntPtr vosk_recognizer_new(IntPtr model, float sampleRate);

  [DllImport("libvosk.dll", CallingConvention = CallingConvention.Cdecl)]
  static extern void vosk_recognizer_free(IntPtr recognizer);

  [DllImport("libvosk.dll", CallingConvention = CallingConvention.Cdecl)]
  static extern int vosk_recognizer_accept_waveform(IntPtr recognizer, byte[] data, int length);

  [DllImport("libvosk.dll", CallingConvention = CallingConvention.Cdecl)]
  static extern IntPtr vosk_recognizer_final_result(IntPtr recognizer);

  static string PtrToUtf8(IntPtr ptr) {
    if (ptr == IntPtr.Zero) return "";
    int len = 0;
    while (Marshal.ReadByte(ptr, len) != 0) len++;
    if (len == 0) return "";
    byte[] bytes = new byte[len];
    Marshal.Copy(ptr, bytes, 0, len);
    return Encoding.UTF8.GetString(bytes);
  }

  static string ExtractText(string json) {
    if (string.IsNullOrEmpty(json)) return "";
    int key = json.IndexOf("\"text\"");
    if (key < 0) return "";
    int colon = json.IndexOf(':', key);
    if (colon < 0) return "";
    int start = json.IndexOf('"', colon + 1);
    if (start < 0) return "";
    int end = json.IndexOf('"', start + 1);
    if (end < 0) return "";
    return json.Substring(start + 1, end - start - 1).Trim();
  }

  static string Transcribe(IntPtr model, string wavPath) {
    byte[] wav = File.ReadAllBytes(wavPath);
    if (wav.Length < 44 || wav[0] != (byte)'R' || wav[8] != (byte)'W') {
      throw new Exception("bad wav");
    }
    int channels = BitConverter.ToInt16(wav, 22);
    int rate = BitConverter.ToInt32(wav, 24);
    int bits = BitConverter.ToInt16(wav, 34);
    int dataOffset = 44;
    for (int i = 12; i + 8 < wav.Length; i++) {
      if (wav[i] == (byte)'d' && wav[i + 1] == (byte)'a' && wav[i + 2] == (byte)'t' && wav[i + 3] == (byte)'a') {
        dataOffset = i + 8;
        break;
      }
    }
    if (channels != 1 || bits != 16) throw new Exception("need mono 16-bit pcm");

    IntPtr recognizer = vosk_recognizer_new(model, rate);
    if (recognizer == IntPtr.Zero) throw new Exception("recognizer failed");
    try {
      int dataLen = wav.Length - dataOffset;
      if (dataLen < 0) dataLen = 0;
      const int step = 8000;
      for (int offset = 0; offset < dataLen; offset += step) {
        int n = Math.Min(step, dataLen - offset);
        byte[] chunk = new byte[n];
        Buffer.BlockCopy(wav, dataOffset + offset, chunk, 0, n);
        vosk_recognizer_accept_waveform(recognizer, chunk, n);
      }
      return ExtractText(PtrToUtf8(vosk_recognizer_final_result(recognizer)));
    } finally {
      vosk_recognizer_free(recognizer);
    }
  }

  static IntPtr LoadModel(string modelDir) {
    IntPtr modelPath = Marshal.StringToHGlobalAnsi(modelDir);
    try {
      IntPtr model = vosk_model_new(modelPath);
      if (model == IntPtr.Zero) throw new Exception("model load failed");
      return model;
    } finally {
      Marshal.FreeHGlobal(modelPath);
    }
  }

  static void SetupNative() {
    string nativeDir = Path.GetDirectoryName(System.Reflection.Assembly.GetExecutingAssembly().Location);
    if (string.IsNullOrEmpty(nativeDir)) nativeDir = Directory.GetCurrentDirectory();
    SetDllDirectory(nativeDir);
  }

  static int Serve(string modelDir) {
    IntPtr model = LoadModel(modelDir);
    Console.Error.WriteLine("ready");
    Console.Error.Flush();
    string line;
    while ((line = Console.In.ReadLine()) != null) {
      line = line.Trim();
      if (line.Length == 0 || line == "quit" || line == "exit") break;
      try {
        string text = Transcribe(model, Path.GetFullPath(line));
        Console.Out.WriteLine(text ?? "");
        Console.Out.Flush();
      } catch (Exception error) {
        Console.Out.WriteLine("ERR\t" + error.Message.Replace('\n', ' ').Replace('\r', ' '));
        Console.Out.Flush();
      }
    }
    vosk_model_free(model);
    return 0;
  }

  static int Main(string[] args) {
    try {
      Console.OutputEncoding = new UTF8Encoding(false);
      Console.InputEncoding = new UTF8Encoding(false);
      if (args.Length < 1) {
        Console.Error.WriteLine("usage: VoskTranscribe <modelDir> [--serve | <wavPath>]");
        return 2;
      }
      SetupNative();
      string modelDir = Path.GetFullPath(args[0]);
      if (!Directory.Exists(modelDir)) {
        Console.Error.WriteLine("model missing");
        return 1;
      }

      if (args.Length >= 2 && args[1] == "--serve") {
        return Serve(modelDir);
      }

      if (args.Length < 2) {
        Console.Error.WriteLine("usage: VoskTranscribe <modelDir> <wavPath>");
        return 2;
      }
      string wavPath = Path.GetFullPath(args[1]);
      if (!File.Exists(wavPath)) {
        Console.Error.WriteLine("wav missing");
        return 1;
      }
      IntPtr model = LoadModel(modelDir);
      try {
        Console.WriteLine(Transcribe(model, wavPath));
        return 0;
      } finally {
        vosk_model_free(model);
      }
    } catch (Exception error) {
      Console.Error.WriteLine(error.Message);
      return 1;
    }
  }
}
