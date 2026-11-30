using PlanR.Bridge.Dampsoft;
using Xunit;

namespace PlanR.Bridge.Tests;

/// <summary>
/// Kontrollbuch aus DS-Win: Ein Antragsdatum allein sagt nicht, ob der Plan bei der Kasse ist. Die Zeile nennt deshalb
/// das eHKP-Kennzeichen und ob DS-Win eine Antragsnummer führt. Die Nummer selbst verlässt die Bridge nicht.
/// Erfundene Daten.
/// </summary>
public sealed class DsWinKassenVersandTests : IDisposable
{
    const string Enc = "cp1252";
    const string Nummer = "ZZ-ERFUNDEN-4711";
    readonly string _daten = Path.Combine(Path.GetTempPath(), "planr-versand-" + Guid.NewGuid().ToString("N"));

    public DsWinKassenVersandTests() => DbfTabelle.CacheLeeren();

    public void Dispose()
    {
        DbfTabelle.CacheLeeren();
        try { Directory.Delete(_daten, true); } catch { /* Temp räumt Windows */ }
    }

    static readonly (string, char, int)[] Plan =
    [
        ("PATNR", 'C', 5), ("HKPNR", 'N', 6), ("NAME", 'C', 25), ("PLANUNGART", 'N', 2), ("ANTRAG", 'D', 8), ("ZUSCHUSS", 'D', 8),
        ("EINGLIED", 'D', 8), ("ABRECH", 'D', 8), ("WNA", 'C', 1), ("EHKP", 'C', 1), ("ANTRAGNR", 'C', 30), ("DEL", 'C', 1),
    ];

    static string[] Zeile(int nr, string ehkp, string antragNr = "", string zuschuss = "") =>
        ["7".PadLeft(5), nr.ToString(), "Beispiel", "19", "20260902", zuschuss, "", "", "N", ehkp, antragNr, ""];

    List<Dictionary<string, object?>> Lesen(params string[][] zeilen)
    {
        TestDbf.Schreiben(Path.Combine(_daten, "PRAX1", "HKPPLAN.DBF"), Plan, zeilen);
        return DsWinHkp.GenehmigtOffen(_daten, null, Enc);
    }

    static Dictionary<string, object?> Nr(List<Dictionary<string, object?>> liste, int nr) =>
        liste.Single(p => Convert.ToInt32(p["number"]) == nr);

    [Fact]
    public void eHKP_mit_Antragsnummer_ist_versendet()
    {
        var p = Nr(Lesen(Zeile(1, "J", Nummer)), 1);
        Assert.Equal(true, p["ehkp"]);
        Assert.Equal(true, p["antragsnummer"]);
    }

    [Fact]
    public void eHKP_mit_Antragsdatum_aber_ohne_Antragsnummer_kommt_als_solcher()
    {
        var p = Nr(Lesen(Zeile(2, "J")), 2);
        Assert.Equal(true, p["ehkp"]);
        Assert.Equal(false, p["antragsnummer"]);
    }

    [Fact]
    public void Papierplan_und_leeres_Kennzeichen_sind_kein_eHKP()
    {
        var liste = Lesen(Zeile(3, "N"), Zeile(4, ""), Zeile(5, "X"), Zeile(6, "j", Nummer));
        Assert.Equal(false, Nr(liste, 3)["ehkp"]);
        Assert.Equal(false, Nr(liste, 4)["ehkp"]);
        Assert.Equal(false, Nr(liste, 5)["ehkp"]);
        Assert.Equal(true, Nr(liste, 6)["ehkp"]);
        Assert.Equal(false, Nr(liste, 3)["antragsnummer"]);
    }

    [Fact]
    public void Die_Antragsnummer_selbst_steht_in_keiner_Zeile()
    {
        var liste = Lesen(Zeile(7, "J", Nummer), Zeile(8, "J", Nummer, zuschuss: "20260910"));
        foreach (var zeile in liste)
            foreach (var wert in zeile.Values)
                Assert.DoesNotContain("ERFUNDEN", Convert.ToString(wert) ?? "");
        Assert.IsType<bool>(Nr(liste, 7)["antragsnummer"]);
    }

    [Fact]
    public void Die_Bridge_laesst_keine_Zeile_weg_und_deutet_nichts()
    {
        var liste = Lesen(Zeile(9, "J", Nummer), Zeile(10, "J"), Zeile(11, "N"));
        Assert.Equal([9, 10, 11], liste.Select(p => Convert.ToInt32(p["number"])).Order());
        Assert.All(liste, p => Assert.Equal("2026-09-02", p["antrag"]));
    }

    [Fact]
    public void Tabelle_ohne_die_Felder_liefert_null_statt_eines_geratenen_Werts()
    {
        var ohne = Plan.Where(f => f.Item1 is not ("EHKP" or "ANTRAGNR")).ToArray();
        TestDbf.Schreiben(Path.Combine(_daten, "PRAX1", "HKPPLAN.DBF"), ohne, [["7".PadLeft(5), "12", "Beispiel", "19", "20260902", "", "", "", "N", ""]]);
        var p = Nr(DsWinHkp.GenehmigtOffen(_daten, null, Enc), 12);
        Assert.Null(p["ehkp"]);
        Assert.Null(p["antragsnummer"]);
    }
}
