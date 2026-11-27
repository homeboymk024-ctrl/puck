using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

class IslandHelper {
  [DllImport("user32.dll")]
  static extern IntPtr GetForegroundWindow();

  [DllImport("user32.dll")]
  static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);

  [DllImport("user32.dll")]
  static extern uint GetClipboardSequenceNumber();

  [DllImport("user32.dll")]
  static extern bool SetForegroundWindow(IntPtr hWnd);

  [DllImport("user32.dll")]
  static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

  [DllImport("user32.dll")]
  static extern bool BringWindowToTop(IntPtr hWnd);

  [DllImport("user32.dll")]
  static extern bool AttachThreadInput(uint a, uint b, bool attach);

  [DllImport("kernel32.dll")]
  static extern uint GetCurrentThreadId();

  [DllImport("user32.dll")]
  static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);

  [DllImport("user32.dll")]
  static extern short GetAsyncKeyState(int vKey);

  [DllImport("user32.dll")]
  static extern bool GetCursorPos(out POINT point);

  [DllImport("user32.dll")]
  static extern IntPtr GetDC(IntPtr hwnd);

  [DllImport("user32.dll")]
  static extern int ReleaseDC(IntPtr hwnd, IntPtr hdc);

  [DllImport("gdi32.dll")]
  static extern uint GetPixel(IntPtr hdc, int x, int y);

  [DllImport("user32.dll")]
  static extern IntPtr LoadCursor(IntPtr instance, int cursor);

  [DllImport("user32.dll")]
  static extern IntPtr SetCursor(IntPtr cursor);

  [StructLayout(LayoutKind.Sequential)]
  struct POINT {
    public int X;
    public int Y;
  }

  static readonly object Gate = new object();
  static volatile bool picking = false;

  static void Say(string line) {
    lock (Gate) {
      Console.WriteLine(line);
    }
  }

  static void Main() {
    UTF8Encoding utf8 = new UTF8Encoding(false);
    Console.InputEncoding = utf8;
    Console.OutputEncoding = utf8;
    StreamWriter writer = new StreamWriter(Console.OpenStandardOutput(), utf8);
    writer.AutoFlush = true;
    Console.SetOut(writer);

    Thread watcher = new Thread(Watch);
    watcher.IsBackground = true;
    watcher.Start();

    string line;
    while ((line = Console.ReadLine()) != null) {
      if (line == "ping") {
        Say("pong");
      } else if (line == "fg") {
        Say("fg\t" + Fore());
      } else if (line == "pick") {
        picking = true;
      } else if (line == "pickcancel") {
        picking = false;
      } else if (line.StartsWith("paste\t")) {
        long hwnd;
        if (!long.TryParse(line.Substring(6), out hwnd)) hwnd = 0;
        FocusAndChord(hwnd, 0x56);
        Say("ok");
      } else if (line.StartsWith("copy\t")) {
        string[] parts = line.Split('\t');
        long hwnd = 0;
        if (parts.Length > 1) long.TryParse(parts[1], out hwnd);
        byte key = 0x43;
        if (parts.Length > 2 && parts[2] == "insert") key = 0x2D;
        WaitUp();
        FocusAndChord(hwnd, key);
        Say("ok");
      } else {
        Say("no");
      }
    }
  }

  static string SampleHex() {
    POINT point;
    if (!GetCursorPos(out point)) return "";
    IntPtr dc = GetDC(IntPtr.Zero);
    if (dc == IntPtr.Zero) return "";
    uint pixel = GetPixel(dc, point.X, point.Y);
    ReleaseDC(IntPtr.Zero, dc);
    if (pixel == 0xFFFFFFFF) return "";
    int r = (int)(pixel & 0xFF);
    int g = (int)((pixel >> 8) & 0xFF);
    int b = (int)((pixel >> 16) & 0xFF);
    return "#" + r.ToString("X2") + g.ToString("X2") + b.ToString("X2");
  }

  static void Watch() {
    uint last = GetClipboardSequenceNumber();
    int lastX = -1;
    int lastY = -1;
    int downX = 0;
    int downY = 0;
    bool lastDown = IsDown(0x01);
    IntPtr cross = LoadCursor(IntPtr.Zero, 32515);
    while (true) {
      uint now = GetClipboardSequenceNumber();
      if (now != last) {
        last = now;
        Say("seq\t" + now.ToString());
      }
      POINT point;
      if (GetCursorPos(out point) && (point.X != lastX || point.Y != lastY)) {
        lastX = point.X;
        lastY = point.Y;
        Say("cursor\t" + point.X.ToString() + "\t" + point.Y.ToString());
      }
      bool down = IsDown(0x01);
      if (picking) {
        if (cross != IntPtr.Zero) SetCursor(cross);
        if (IsDown(0x1B)) {
          picking = false;
          Say("pick\t");
        } else if (down && !lastDown) {
          string hex = SampleHex();
          picking = false;
          Say("pick\t" + hex);
        }
      } else if (down && !lastDown) {
        POINT at;
        if (GetCursorPos(out at)) {
          downX = at.X;
          downY = at.Y;
        }
        Say("btn\tdown");
      } else if (!down && lastDown) {
        POINT at;
        int dx = 0;
        int dy = 0;
        if (GetCursorPos(out at)) {
          dx = at.X - downX;
          dy = at.Y - downY;
        }
        if (dx * dx + dy * dy <= 256) Say("btn\tup");
        else Say("btn\trelease");
      }
      lastDown = down;
      Thread.Sleep(16);
    }
  }

  static string Fore() {
    IntPtr hwnd = GetForegroundWindow();
    uint pid;
    GetWindowThreadProcessId(hwnd, out pid);
    string name = "";
    try {
      name = Process.GetProcessById((int)pid).ProcessName;
    } catch {
      name = "";
    }
    if (name == null) name = "";
    name = name.Replace("\t", " ").Replace("\r", " ").Replace("\n", " ");
    return hwnd.ToInt64().ToString() + "\t" + name;
  }

  static bool IsDown(int vk) {
    return (GetAsyncKeyState(vk) & 0x8000) != 0;
  }

  static void WaitUp() {
    int spins = 0;
    while (spins < 40) {
      if (!IsDown(0x11) && !IsDown(0x12) && !IsDown(0x10) && !IsDown(0x43)) return;
      Thread.Sleep(25);
      spins++;
    }
  }

  static void FocusAndChord(long hwndValue, byte key) {
    if (hwndValue == 0) {
      Chord(key);
      return;
    }
    IntPtr hwnd = new IntPtr(hwndValue);
    IntPtr fore = GetForegroundWindow();
    uint dummy;
    uint foreThread = GetWindowThreadProcessId(fore, out dummy);
    uint targetThread = GetWindowThreadProcessId(hwnd, out dummy);
    uint thisThread = GetCurrentThreadId();
    bool attachedFore = false;
    bool attachedTarget = false;
    if (foreThread != 0 && foreThread != thisThread) {
      attachedFore = AttachThreadInput(foreThread, thisThread, true);
    }
    if (targetThread != 0 && targetThread != thisThread && targetThread != foreThread) {
      attachedTarget = AttachThreadInput(targetThread, thisThread, true);
    }
    ShowWindow(hwnd, 9);
    BringWindowToTop(hwnd);
    SetForegroundWindow(hwnd);
    Thread.Sleep(60);
    Chord(key);
    if (attachedTarget) AttachThreadInput(targetThread, thisThread, false);
    if (attachedFore) AttachThreadInput(foreThread, thisThread, false);
  }

  static void Chord(byte key) {
    keybd_event(0x11, 0, 0, UIntPtr.Zero);
    keybd_event(key, 0, 0, UIntPtr.Zero);
    Thread.Sleep(30);
    keybd_event(key, 0, 2, UIntPtr.Zero);
    keybd_event(0x11, 0, 2, UIntPtr.Zero);
  }
}
