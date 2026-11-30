using PlanR.Bridge.Dampsoft;
using Xunit;

namespace PlanR.Bridge.Tests;

/// <summary>
/// Kontrollbuch aus DS-Win: DS-Win trägt das Antragsdatum auch in Privatpläne ein. Die Zeile sagt deshalb, ob der
/// Plan nach seiner Planart an eine gesetzliche Kasse geht; PlanR lässt die anderen aus der Liste "Bei der Kasse".
/// Erfundene Daten.
/// </summary>
public sealed class DsWinKassenPlanartTests : IDisposable
{
    const string Enc = "cp1252";
    readonly string _daten = Path.Combine(Path.GetTempPath(), "planr-planart-" + Guid.NewGuid().ToString("N"));

    public DsWinKassenPlanartTests() => DbfTabelle.CacheLeeren();

    public void Dispose()
    {
        DbfTabelle.CacheLeeren();
        try { Directory.Delete(_daten, true); } catch { /* Temp räumt Windows */ }
    }

    static readonly (string, char, int)[] Plan =
    [
        ("PATNR", 'C', 5), ("HKPNR", 'N', 6), ("NAME", 'C', 25), ("PLANUNGART", 'N', 2), ("ANTRAG", 'D', 8), ("ZUSCHUSS", 'D', 8),
        ("EINGLIED", 'D', 8), ("ABRECH", 'D', 8), ("WNA", 'C', 1), ("DEL", 'C', 1),
    ];

    static string[] Zeile(int nr, string art, string antrag = "20260902", string zuschuss = "") =>
        ["7".PadLeft(5), nr.ToString(), "Beispiel", art, antrag, zuschuss, "", "", "N", ""];

    List<Dictionary<string, object?>> Lesen(params string[][] zeilen)
    {
        TestDbf.Schreiben(Path.Combine(_daten, "PRAX1", "HKPPLAN.DBF"), Plan, zeilen);
        return DsWinHkp.GenehmigtOffen(_daten, null, Enc);
    }

    static object? Kassenplan(List<Dictionary<string, object?>> liste, int nr) =>
        liste.Single(p => Convert.ToInt32(p["number"]) == nr)["kassenplan"];

    [Fact]
    public void Privatplan_und_Mehrkostenvereinbarung_mit_Antragsdatum_sind_kein_Kassenplan()
    {
        var liste = Lesen(Zeile(1, "2"), Zeile(2, "8"), Zeile(3, "2", zuschuss: "20260910"));
        Assert.Equal(false, Kassenplan(liste, 1));
        Assert.Equal(false, Kassenplan(liste, 2));
        Assert.Equal(false, Kassenplan(liste, 3));
    }

    [Fact]
    public void Kassen_HKP_ist_ein_Kassenplan_auch_mit_weiteren_Bits()
    {
        var liste = Lesen(Zeile(4, "19"), Zeile(5, "1"), Zeile(6, "3", zuschuss: "20260910"));
        Assert.Equal(true, Kassenplan(liste, 4));
        Assert.Equal(true, Kassenplan(liste, 5));
        Assert.Equal(true, Kassenplan(liste, 6));
    }

    [Fact]
    public void Eine_Planart_die_die_Bridge_nicht_kennt_bleibt_offen_und_die_Zeile_kommt_trotzdem()
    {
        var liste = Lesen(Zeile(7, "0"), Zeile(8, ""), Zeile(9, "4"), Zeile(10, "16"));
        Assert.Equal(4, liste.Count);
        Assert.All(liste, p => Assert.Null(p["kassenplan"]));
    }

    [Fact]
    public void Die_Bridge_laesst_keine_Zeile_weg()
    {
        // Was in der Liste steht, entscheidet PlanR. Ein altes PlanR zeigt wie bisher alle.
        var liste = Lesen(Zeile(11, "2"), Zeile(12, "19"), Zeile(13, "8"));
        Assert.Equal([11, 12, 13], liste.Select(p => Convert.ToInt32(p["number"])).Order());
    }

    [Fact]
    public void Tabelle_ohne_das_Feld_liefert_null_statt_eines_geratenen_Werts()
    {
        var ohne = Plan.Where(f => f.Item1 != "PLANUNGART").ToArray();
        TestDbf.Schreiben(Path.Combine(_daten, "PRAX1", "HKPPLAN.DBF"), ohne, [["7".PadLeft(5), "14", "Beispiel", "20260902", "", "", "", "N", ""]]);
        Assert.Null(Kassenplan(DsWinHkp.GenehmigtOffen(_daten, null, Enc), 14));
    }
}
