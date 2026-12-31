param(
    [string]$ExePath = "c:\Users\THIS PC\vein\runtime\vein-core.exe",
    [string]$ProductName = "Vein",
    [string]$FileDescription = "Vein",
    [string]$CompanyName = "expel.lol",
    [string]$Copyright = "made by expel.lol",
    [string]$Version = "1.0.0"
)

$ErrorActionPreference = "Stop"

$cs = @"
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

public static class VeinVersionPatcher
{
    const uint LOAD_LIBRARY_AS_DATAFILE = 0x00000002;
    static readonly IntPtr RT_VERSION = new IntPtr(16);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    static extern IntPtr LoadLibraryExW(string lpFileName, IntPtr hFile, uint dwFlags);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool FreeLibrary(IntPtr hModule);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern IntPtr FindResourceExW(IntPtr hModule, IntPtr lpType, IntPtr lpName, ushort wLanguage);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern IntPtr LoadResource(IntPtr hModule, IntPtr hResInfo);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern IntPtr LockResource(IntPtr hResData);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern uint SizeofResource(IntPtr hModule, IntPtr hResInfo);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool EnumResourceLanguagesW(IntPtr hModule, IntPtr lpszType, IntPtr lpszName, EnumResLangDelegate lpEnumFunc, IntPtr lParam);
    delegate bool EnumResLangDelegate(IntPtr hModule, IntPtr lpszType, IntPtr lpszName, ushort wIDLanguage, IntPtr lParam);
    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    static extern IntPtr BeginUpdateResourceW(string pFileName, bool bDeleteExistingResources);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool UpdateResourceW(IntPtr hUpdate, IntPtr lpType, IntPtr lpName, ushort wLanguage, byte[] lpData, uint cbData);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool EndUpdateResourceW(IntPtr hUpdate, bool fDiscard);

    static void Align4(MemoryStream ms)
    {
        long rem = ms.Length % 4;
        if (rem != 0)
        {
            for (long i = 0; i < 4 - rem; i++) ms.WriteByte(0);
        }
    }

    static byte[] BuildNode(string key, ushort type, byte[] valueBytes, List<byte[]> children, bool valueIsWChars)
    {
        using (var ms = new MemoryStream())
        using (var bw = new BinaryWriter(ms))
        {
            bw.Write((ushort)0);
            ushort valLen = valueBytes == null ? (ushort)0 : (valueIsWChars ? (ushort)(valueBytes.Length / 2) : (ushort)valueBytes.Length);
            bw.Write(valLen);
            bw.Write(type);
            byte[] keyBytes = Encoding.Unicode.GetBytes(key + "\0");
            bw.Write(keyBytes);
            Align4(ms);
            if (valueBytes != null && valueBytes.Length > 0)
            {
                bw.Write(valueBytes);
                Align4(ms);
            }
            if (children != null)
            {
                for (int i = 0; i < children.Count; i++)
                {
                    bw.Write(children[i]);
                    if (i + 1 < children.Count) Align4(ms);
                }
            }
            byte[] data = ms.ToArray();
            ushort totalLen = (ushort)data.Length;
            data[0] = (byte)(totalLen & 0xFF);
            data[1] = (byte)((totalLen >> 8) & 0xFF);
            return data;
        }
    }

    static byte[] StrNode(string key, string val)
    {
        byte[] vb = Encoding.Unicode.GetBytes((val ?? "") + "\0");
        return BuildNode(key, 1, vb, null, true);
    }

    public static void Patch(string exePath, string product, string desc, string company, string copyright, string version)
    {
        byte[] fixedInfo = new byte[52];
        var langs = new List<ushort>();
        IntPtr hMod = LoadLibraryExW(exePath, IntPtr.Zero, LOAD_LIBRARY_AS_DATAFILE);
        if (hMod == IntPtr.Zero) throw new Exception("LoadLibraryExW failed: " + Marshal.GetLastWin32Error());
        try
        {
            EnumResourceLanguagesW(hMod, RT_VERSION, new IntPtr(1), (m, t, n, lang, l) =>
            {
                langs.Add(lang);
                return true;
            }, IntPtr.Zero);
            if (langs.Count == 0) langs.Add(1033);
            IntPtr hRes = FindResourceExW(hMod, RT_VERSION, new IntPtr(1), langs[0]);
            if (hRes != IntPtr.Zero)
            {
                uint sz = SizeofResource(hMod, hRes);
                IntPtr hLoad = LoadResource(hMod, hRes);
                IntPtr pData = LockResource(hLoad);
                if (sz >= 92 && pData != IntPtr.Zero)
                {
                    byte[] raw = new byte[sz];
                    Marshal.Copy(pData, raw, 0, (int)sz);
                    Buffer.BlockCopy(raw, 40, fixedInfo, 0, 52);
                }
            }
        }
        finally
        {
            FreeLibrary(hMod);
        }

        string origName = Path.GetFileName(exePath);
        var entries = new List<byte[]>
        {
            StrNode("CompanyName", company),
            StrNode("FileDescription", desc),
            StrNode("FileVersion", version),
            StrNode("InternalName", product),
            StrNode("LegalCopyright", copyright),
            StrNode("OriginalFilename", origName),
            StrNode("ProductName", product),
            StrNode("ProductVersion", version),
        };

        byte[] strTable = BuildNode("040904B0", 1, null, entries, false);
        byte[] strFileInfo = BuildNode("StringFileInfo", 1, null, new List<byte[]> { strTable }, false);
        byte[] transVal = BitConverter.GetBytes((uint)0x04B00409);
        byte[] transNode = BuildNode("Translation", 0, transVal, null, false);
        byte[] varFileInfo = BuildNode("VarFileInfo", 1, null, new List<byte[]> { transNode }, false);
        byte[] root = BuildNode("VS_VERSION_INFO", 0, fixedInfo, new List<byte[]> { strFileInfo, varFileInfo }, false);

        IntPtr hUpd = BeginUpdateResourceW(exePath, false);
        if (hUpd == IntPtr.Zero) throw new Exception("BeginUpdateResourceW failed: " + Marshal.GetLastWin32Error());
        foreach (var lang in langs)
        {
            if (lang != 1033)
            {
                UpdateResourceW(hUpd, RT_VERSION, new IntPtr(1), lang, null, 0);
            }
        }
        bool ok = UpdateResourceW(hUpd, RT_VERSION, new IntPtr(1), 1033, root, (uint)root.Length);
        if (!EndUpdateResourceW(hUpd, !ok))
        {
            throw new Exception("EndUpdateResourceW failed: " + Marshal.GetLastWin32Error());
        }
        Console.WriteLine("Patched RT_VERSION in " + exePath + " (" + root.Length + " bytes)");
    }
}
"@

Add-Type -TypeDefinition $cs
[VeinVersionPatcher]::Patch($ExePath, $ProductName, $FileDescription, $CompanyName, $Copyright, $Version)
