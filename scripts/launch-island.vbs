Option Explicit
Dim sh, fso, root, node, wmi, procs, proc, running, envPath
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
root = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName))
node = sh.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\Programs\nodejs\node.exe"
If Not fso.FileExists(node) Then node = "node"

running = False
Set wmi = GetObject("winmgmts:\\.\root\cimv2")
Set procs = wmi.ExecQuery("Select CommandLine From Win32_Process Where Name='node.exe'")
For Each proc In procs
  If Not IsNull(proc.CommandLine) Then
    If InStr(1, proc.CommandLine, "scripts\dev.mjs", vbTextCompare) > 0 Then
      If InStr(1, proc.CommandLine, "dimamic island", vbTextCompare) > 0 Then
        running = True
        Exit For
      End If
    End If
  End If
Next
If running Then WScript.Quit 0

envPath = sh.Environment("Process")("PATH")
If fso.FileExists(node) Then
  sh.Environment("Process")("PATH") = fso.GetParentFolderName(node) & ";" & envPath
End If
sh.CurrentDirectory = root
sh.Run """" & node & """ """ & root & "\scripts\dev.mjs""", 0, False
