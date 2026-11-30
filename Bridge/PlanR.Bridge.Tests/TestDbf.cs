using System.Text;

namespace PlanR.Bridge.Tests;

/// <summary>Schreibt eine kleine DBF-Tabelle mit erfundenen Daten für Tests.</summary>
static class TestDbf
{
    public static void Schreiben(string pfad, (string Name, char Art, int Laenge)[] felder, string[][] zeilen)
    {
        Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
        var enc = Encoding.GetEncoding(1252);
        var breite = 1 + felder.Sum(f => f.Laenge);
        var kopf = 32 + 32 * felder.Length + 1;
        Directory.CreateDirectory(Path.GetDirectoryName(pfad)!);
        using var ms = new MemoryStream();
        var h = new byte[32];
        h[0] = 0x03;
        BitConverter.GetBytes(zeilen.Length).CopyTo(h, 4);
        BitConverter.GetBytes((ushort)kopf).CopyTo(h, 8);
        BitConverter.GetBytes((ushort)breite).CopyTo(h, 10);
        ms.Write(h);
        foreach (var (n, art, laenge) in felder)
        {
            var d = new byte[32];
            Encoding.ASCII.GetBytes(n).CopyTo(d, 0);
            d[11] = (byte)art;
            d[16] = (byte)laenge;
            ms.Write(d);
        }
        ms.WriteByte(13);
        foreach (var z in zeilen)
        {
            ms.WriteByte(0x20);
            for (var i = 0; i < felder.Length; i++)
                ms.Write(enc.GetBytes((i < z.Length ? z[i] : "").PadRight(felder[i].Laenge)[..felder[i].Laenge]));
        }
        File.WriteAllBytes(pfad, ms.ToArray());
    }
}
