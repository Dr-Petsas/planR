using System.Text;
using PlanR.Bridge.Dampsoft;
using Xunit;

namespace PlanR.Bridge.Tests;

/// <summary>Patientendokumente aus QMDOC.DBF, nur lesend: Liste nur des Patienten, Datei nur PDF/Bild. Erfundene Daten.</summary>
public sealed class DsWinDokumenteTests : IDisposable
{
    const string Enc = "cp1252";
    readonly string _root;

    public DsWinDokumenteTests()
    {
        Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
        _root = Path.Combine(Path.GetTempPath(), "planr-dok-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(Path.Combine(_root, "DOKU"));
        DbfTabelle.CacheLeeren();
        File.WriteAllBytes(Path.Combine(_root, "DOKU", "gutachten.pdf"), Encoding.ASCII.GetBytes("%PDF-1.4 test"));
        File.WriteAllBytes(Path.Combine(_root, "DOKU", "brief.doc"), new byte[] { 1, 2, 3 });
        TestDbf.Schreiben(Path.Combine(_root, "QMDOC.DBF"),
            [("INR", 'N', 8), ("DATUM", 'C', 8), ("PATNR", 'C', 5), ("DESCR", 'C', 60), ("FILE", 'C', 120)],
            [
                ["1", "20260110", "   12", "Gutachten PAR", @"DOKU\gutachten.pdf"],
                ["2", "20260111", "   12", "Brief Word", @"DOKU\brief.doc"],
                ["3", "20260112", "   13", "anderer Patient", @"DOKU\gutachten.pdf"],
            ]);
    }

    public void Dispose()
    {
        DbfTabelle.CacheLeeren();
        try { Directory.Delete(_root, true); } catch { /* Temp räumt Windows */ }
    }

    [Fact]
    public void Liste_nur_Patient_neueste_zuerst()
    {
        var l = (List<Dictionary<string, object?>>)DsWinDokumente.Liste(_root, "12", Enc)["items"]!;
        Assert.Equal(2, l.Count);
        Assert.Equal("2", l[0]["nr"]);
        Assert.Equal(false, l[0]["holbar"]);
        Assert.Equal("Gutachten PAR", l[1]["titel"]);
        Assert.Equal(true, l[1]["holbar"]);
    }

    [Fact]
    public void Datei_nur_eigener_Patient_und_erlaubter_Typ()
    {
        var d = DsWinDokumente.Datei(_root, "12", "1", Enc);
        Assert.NotNull(d);
        Assert.Equal("application/pdf", d!["mime"]);
        Assert.StartsWith("%PDF", Encoding.ASCII.GetString(Convert.FromBase64String((string)d["base64"]!)));
        Assert.Null(DsWinDokumente.Datei(_root, "12", "2", Enc));
        Assert.Null(DsWinDokumente.Datei(_root, "12", "3", Enc));
    }

    [Fact]
    public void Pfade_erlaubt()
    {
        Assert.True(Pfade.Erlaubt("GET", "/patients/12/dokumente"));
        Assert.True(Pfade.Erlaubt("GET", "/patients/12/dokumente/7"));
        Assert.False(Pfade.Erlaubt("POST", "/patients/12/dokumente"));
        Assert.False(Pfade.Erlaubt("GET", "/patients/12/dokumente/x"));
    }
}
