using System.Text;
using PlanR.Bridge.Dampsoft;
using Xunit;

namespace PlanR.Bridge.Tests;

/// <summary>
/// DS-Win-View (PATVIEW.DBF), nur lesend. Spalten wie in einer DS-Win-Installation, Daten erfunden.
/// Laufwerk als Leerzeichen = Laufwerk des DS-Win (laut DS-Win-View-Handbuch); an einer Praxis ungetestet.
/// </summary>
public sealed class DsWinViewTests : IDisposable
{
    const string Enc = "cp1252";
    readonly string _basis;
    readonly string _root;

    public DsWinViewTests()
    {
        Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
        _basis = Path.Combine(Path.GetTempPath(), "planr-view-" + Guid.NewGuid().ToString("N"));
        _root = Path.Combine(_basis, "TDAMP", "DS");
        Directory.CreateDirectory(Path.Combine(_basis, "TDAMP", "bilder"));
        DbfTabelle.CacheLeeren();
        File.WriteAllBytes(Path.Combine(_basis, "TDAMP", "bilder", "opg.jpg"), [0xFF, 0xD8, 0xFF, 0xD9]);
        File.WriteAllBytes(Path.Combine(_basis, "TDAMP", "bilder", "foto.cmp"), [1, 2, 3]);
        TestDbf.Schreiben(Path.Combine(_root, "daten", "PATVIEW.DBF"),
            [("PATNR", 'C', 5), ("DATEI", 'C', 200), ("LFDNR", 'N', 4), ("KAT", 'C', 20), ("SUBKAT", 'C', 30), ("EXTPRG", 'C', 200),
             ("DATUM", 'D', 8), ("ZAHN", 'C', 60), ("GESPERRT", 'C', 1)],
            [
                ["   12", @" :\TDAMP\bilder\opg.jpg", "1", "Röntgen", "OPG", "@@@_DAMPSOFT_FILE_@@@", "20260110", "", ""],
                ["   12", @" :\TDAMP\bilder\foto.cmp", "2", "Kamera", "", "", "20260111", "11,21", ""],
                ["   12", @"1:\Roe\aufnahme.jpg", "3", "Röntgen", "", "", "20260112", "", ""],
                ["   12", @" :\TDAMP\bilder\opg.jpg", "4", "Röntgen", "", @"C:\DBSWIN\dbswin.exe", "20260113", "", ""],
                ["   12", @" :\TDAMP\bilder\opg.jpg", "5", "Röntgen", "", "", "20260114", "", "J"],
                ["   13", @" :\TDAMP\bilder\opg.jpg", "6", "Röntgen", "", "", "20260115", "", ""],
                ["@STAT", @" :\TDAMP\DS\bmp\x.wmf", "1", "System", "", "", "", "", ""],
            ]);
    }

    public void Dispose()
    {
        DbfTabelle.CacheLeeren();
        try { Directory.Delete(_basis, true); } catch { /* Temp räumt Windows */ }
    }

    [Fact]
    public void Leerzeichen_als_Laufwerk_ist_das_Laufwerk_des_DsWin()
    {
        Assert.Equal(Path.Combine(_basis, "TDAMP", "bilder", "opg.jpg"), DsWinDokumente.ViewPfad(_root, @":\TDAMP\bilder\opg.jpg"));
        Assert.Equal(@"\SERVER\TDAMP\bilder\a.jpg", DsWinDokumente.ViewPfad(@"\SERVER\TDAMP\DS", @":\TDAMP\bilder\a.jpg"));
        Assert.Equal(@"D:\TDAMP\bilder\a.jpg", DsWinDokumente.ViewPfad(@"D:\TDAMP\DS", @":\TDAMP\bilder\a.jpg"));
        Assert.Null(DsWinDokumente.ViewPfad(_root, @"2:\Roe\a.jpg"));   // View-Laufwerk aus den Einstellungen: unbekannt
        Assert.Null(DsWinDokumente.ViewPfad(_root, @"bilder\a.jpg"));
    }

    [Fact]
    public void Liste_nur_Patient_mit_holbar_nur_fuer_eigene_Dateien_bekannter_Formate()
    {
        var l = (List<Dictionary<string, object?>>)DsWinDokumente.Liste(_root, "12", Enc)["items"]!;
        Assert.Equal(5, l.Count);
        var nr = (int n) => (DsWinDokumente.ViewBasis + n).ToString();
        var e = l.ToDictionary(x => (string)x["nr"]!);
        Assert.Equal(("OPG", "2026-01-10", "jpg", true, "bild"), ((string)e[nr(1)]["titel"]!, (string)e[nr(1)]["date"]!, (string)e[nr(1)]["typ"]!, (bool)e[nr(1)]["holbar"]!, (string)e[nr(1)]["art"]!));
        Assert.Equal(("Kamera (Zahn 11,21)", false), ((string)e[nr(2)]["titel"]!, (bool)e[nr(2)]["holbar"]!));   // .CMP
        Assert.False((bool)e[nr(3)]["holbar"]!);   // View-Laufwerk 1
        Assert.False((bool)e[nr(4)]["holbar"]!);   // Verweis auf Röntgenprogramm
        Assert.False((bool)e[nr(5)]["holbar"]!);   // gesperrt
    }

    [Fact]
    public void Datei_nur_eigener_Patient_und_nur_holbare()
    {
        var d = DsWinDokumente.Datei(_root, "12", (DsWinDokumente.ViewBasis + 1).ToString(), Enc)!;
        Assert.Equal(("image/jpeg", "opg.jpg"), ((string)d["mime"]!, (string)d["name"]!));
        Assert.Equal(new byte[] { 0xFF, 0xD8, 0xFF, 0xD9 }, Convert.FromBase64String((string)d["base64"]!));
        foreach (var n in new[] { 2, 3, 4, 5, 6, 99 })
            Assert.Null(DsWinDokumente.Datei(_root, "12", (DsWinDokumente.ViewBasis + n).ToString(), Enc));
    }
}
