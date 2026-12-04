using System.Text;
using PlanR.Bridge.Dampsoft;
using Xunit;

namespace PlanR.Bridge.Tests;

/// <summary>Notizen der DS-Win-Karteikarte (NOTIZEN.DBF), nur lesend: Zeilen je Notiz zusammengesetzt, nur der Patient,
/// ausgeblendete Notizen nicht. Erfundene Daten.</summary>
public sealed class DsWinNotizenTests : IDisposable
{
    const string Enc = "cp1252";
    readonly string _daten;

    public DsWinNotizenTests()
    {
        Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
        _daten = Path.Combine(Path.GetTempPath(), "planr-notizen-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(_daten);
        DbfTabelle.CacheLeeren();
    }

    public void Dispose()
    {
        DbfTabelle.CacheLeeren();
        try { Directory.Delete(_daten, true); } catch { /* Temp räumt Windows */ }
    }

    static readonly (string, char, int)[] Felder =
        [("PATNR", 'C', 5), ("DATUM", 'C', 8), ("UHRZEIT", 'C', 5), ("COUNT", 'N', 3), ("NOTIZ", 'C', 80), ("TEXTNR", 'N', 3), ("SHOW", 'C', 1)];

    [Fact]
    public void Notizen_zusammengesetzt_neueste_zuerst_nur_Patient_und_sichtbar()
    {
        TestDbf.Schreiben(Path.Combine(_daten, "NOTIZEN.DBF"), Felder,
        [
            ["   12", "20260105", "09:10", "2", "erschwerter Zugang.", "0", "J"],
            ["   12", "20260105", "09:10", "1", "Starke Blutung,", "0", "J"],
            ["   12", "20251120", "14:00", "1", "Aufklärung Implantat erfolgt.", "0", "J"],
            ["   12", "20251121", "08:00", "1", "ausgeblendet", "0", "N"],
            ["   13", "20260105", "09:10", "1", "anderer Patient", "0", "J"],
        ]);
        var e = (List<Dictionary<string, object?>>)DsWinNotizen.Lesen(_daten, "12", Enc)["entries"]!;
        Assert.Equal(2, e.Count);
        Assert.Equal("2026-01-05", e[0]["date"]);
        Assert.Equal("Starke Blutung, erschwerter Zugang.", e[0]["text"]);
        Assert.Equal("Aufklärung Implantat erfolgt.", e[1]["text"]);
    }

    [Fact]
    public void Ohne_Tabelle_leer()
    {
        var e = (List<Dictionary<string, object?>>)DsWinNotizen.Lesen(_daten, "12", Enc)["entries"]!;
        Assert.Empty(e);
    }

    [Fact]
    public void Pfad_erlaubt()
    {
        Assert.True(Pfade.Erlaubt("GET", "/patients/12/notizen"));
        Assert.False(Pfade.Erlaubt("POST", "/patients/12/notizen"));
    }
}
