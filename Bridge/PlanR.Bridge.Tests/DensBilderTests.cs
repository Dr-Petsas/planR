using PlanR.Bridge.Dens;
using Xunit;

namespace PlanR.Bridge.Tests;

/// <summary>
/// DENSoffice-Bilder und -Dokumente nur lesen (für ReplyR). Satzaufbau und .STI-Format an der DENS-Demo bestimmt;
/// die Tests bauen beides künstlich nach, ohne echte Patientendaten.
/// </summary>
public class DensBilderTests
{
    static string Ordner()
    {
        var d = Path.Combine(Path.GetTempPath(), "planr-dens-bilder-" + Guid.NewGuid().ToString("N")[..8]);
        Directory.CreateDirectory(d);
        return d;
    }

    static byte[] BildSatz(uint nr, uint pat, string datei, int tag, int monat, int jahr, uint textId, string zaehne)
    {
        var s = new byte[70];
        BitConverter.GetBytes(nr).CopyTo(s, 0);
        BitConverter.GetBytes(pat).CopyTo(s, 4);
        BitConverter.GetBytes((ushort)1).CopyTo(s, 8);
        DensPfad.Cp1252.GetBytes(datei).CopyTo(s, 12);
        s[28] = (byte)tag; s[29] = (byte)monat;
        BitConverter.GetBytes((ushort)jahr).CopyTo(s, 30);
        s[32] = 44; s[33] = 11;
        BitConverter.GetBytes((ushort)16).CopyTo(s, 34);
        BitConverter.GetBytes(textId).CopyTo(s, 44);
        DensPfad.Cp1252.GetBytes(zaehne).CopyTo(s, 50);
        return s;
    }

    static byte[] TextSatz(uint id, string text)
    {
        var s = new byte[60];
        BitConverter.GetBytes(id).CopyTo(s, 0);
        BitConverter.GetBytes((ushort)(text.Length + 1)).CopyTo(s, 4);
        DensPfad.Cp1252.GetBytes(text).CopyTo(s, 6);
        return s;
    }

    // Kleinstes JPEG-Gerüst: SOI, APP0, SOS mit Daten (inkl. FF 00 und RST0), EOI
    static readonly byte[] Jpeg =
    [
        0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x04, 0x4A, 0x46,
        0xFF, 0xDA, 0x00, 0x03, 0x01, 0x12, 0xFF, 0x00, 0x34, 0xFF, 0xD0, 0x56,
        0xFF, 0xD9,
    ];

    static byte[] Sti() => [.. new byte[] { 0x02, 0x00, 0x01, 0x00, 0x00, 0x03, 0x40, 0x02, 0x47, 0x5B, 0x01, 0x00, 0x03, 0x00 }, .. Jpeg, .. "BM"u8.ToArray(), 0xFF, 0xD9, 0x00];

    [Fact]
    public void BildSatz_wirdGelesen()
    {
        var b = DensBilder.BildLesen(BildSatz(7, 2, "DVHNRGPA.STI", 16, 3, 1999, 1, "11,12"))!;
        Assert.Equal((7u, 2u, "DVHNRGPA.STI", "1999-03-16", "11:44", 1u, "11,12"), (b.Nr, b.PatNr, b.Datei, b.Datum, b.Zeit, b.TextId, b.Zaehne));
        Assert.Null(DensBilder.BildLesen(new byte[20]));
        Assert.Null(DensBilder.BildLesen(BildSatz(1, 2, "..\\x.sti", 1, 1, 2000, 0, "")));
    }

    [Fact]
    public void Sti_liefertNurDasJpeg_ohneVorspannUndVorschaubild()
    {
        Assert.Equal(Jpeg, DensBilder.StiZuJpeg(Sti()));
        Assert.Null(DensBilder.StiZuJpeg([0x01, 0x02, 0x03]));
        Assert.Null(DensBilder.StiZuJpeg([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x04]));   // abgeschnitten
    }

    [Fact]
    public void Liste_undDatei_ausBildordnerUndDokumentordner()
    {
        var w = Ordner();
        var bilder = Path.Combine(w, "Images");
        var dok = Path.Combine(w, "Dok");
        Directory.CreateDirectory(Path.Combine(bilder, "J1999"));
        File.WriteAllBytes(Path.Combine(bilder, "J1999", "DVHNRGPA.STI"), Sti());
        Directory.CreateDirectory(Path.Combine(dok, "2"));
        File.WriteAllBytes(Path.Combine(dok, "2", "Brief.pdf"), "%PDF-1.4"u8.ToArray());
        File.WriteAllBytes(Path.Combine(dok, "2", "notiz.doft"), [1, 2, 3]);
        Directory.CreateDirectory(Path.Combine(dok, "3"));
        File.WriteAllBytes(Path.Combine(dok, "3", "fremd.pdf"), "%PDF"u8.ToArray());

        var b = new[] { DensBilder.BildLesen(BildSatz(7, 2, "DVHNRGPA.STI", 16, 3, 1999, 1, "11,12"))! };
        var texte = DensBilder.TexteLesen([TextSatz(1, "Frontzähne")]);

        var liste = (List<Dictionary<string, object?>>)DensBilder.Liste(b, texte, dok, "2")["items"]!;
        Assert.Equal(2, liste.Count);
        var bild = liste.Single(e => (string)e["art"]! == "bild");
        Assert.Equal(("7", "Frontzähne (Zahn 11,12)", "1999-03-16"), ((string)bild["nr"]!, (string)bild["titel"]!, (string)bild["date"]!));
        var brief = liste.Single(e => (string)e["art"]! == "dokument");
        Assert.Equal(("Brief", "pdf"), ((string)brief["titel"]!, (string)brief["typ"]!));

        var jpeg = DensBilder.Datei(b, texte, bilder, dok, "2", "7")!;
        Assert.Equal(("image/jpeg", "DVHNRGPA.jpg"), ((string)jpeg["mime"]!, (string)jpeg["name"]!));
        Assert.Equal(Jpeg, Convert.FromBase64String((string)jpeg["base64"]!));

        var pdf = DensBilder.Datei(b, texte, bilder, dok, "2", (string)brief["nr"]!)!;
        Assert.Equal("application/pdf", pdf["mime"]);

        // Fremder Patient, unbekannte Nummer, Datei eines anderen Patienten: nichts
        Assert.Null(DensBilder.Datei(b, texte, bilder, dok, "3", "7"));
        Assert.Null(DensBilder.Datei(b, texte, bilder, dok, "2", "8"));
        Assert.Null(DensBilder.Datei(b, texte, bilder, dok, "2", DensBilder.DokumentNr("fremd.pdf").ToString()));
    }

    [Fact]
    public void Ablageordner_ausDerIni_sonstUnterDerBank()
    {
        var w = Ordner();
        var ini = Path.Combine(w, "DENSoffice.ini");
        File.WriteAllLines(ini, ["[MANDANTEN]", "AKTUELL=2", @"IMAGEPATH2=C:\Dens\Bank_TI\Images", @"DOKUMENTPATH2=C:\Dens\Bank_TI\Dok"], DensPfad.Cp1252);
        Assert.Equal((@"C:\Dens\Bank_TI\Images", @"C:\Dens\Bank_TI\Dok"), DensPfad.Ablageordner(new DensInstallConfig(@"C:\Dens\Bank_TI", "", "", ini, "2")));
        Assert.Equal((@"C:\B\Images", @"C:\B\Dok"), DensPfad.Ablageordner(new DensInstallConfig(@"C:\B", "", "", ini, "1")));
    }
}
