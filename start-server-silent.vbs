Option Explicit
Dim sh, fso, base, nodeExe, serverJs
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
base = fso.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = base
nodeExe = base & "\node.exe"
If Not fso.FileExists(nodeExe) Then nodeExe = "node.exe"
serverJs = base & "\server\index.js"
sh.Run """" & nodeExe & """ """ & serverJs & """", 0, False