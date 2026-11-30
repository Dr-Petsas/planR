using PlanR.Bridge.Dampsoft;
using Xunit;

namespace PlanR.Bridge.Tests;

/// <summary>
/// Kontrollbuch aus DS-Win: Das Kennzeichen "wird nicht abgerechnet" (WNA) kommt mit, so wie es im Plan steht.
/// DS-Win setzt es beim Verarbeiten einer Ablehnung oder eines fehlerhaften Antrags und am Ursprungsplan eines
/// Änderungsantrags (Dampsoft, Programmbedienung e-health 5.4, 13.10, 13.11 und 14.12 bis 14.17). Erfundene Daten.
/// </summary>
public sealed class DsWinKassenWnaTests : IDisposable
{
    const string Enc = "cp1252";
    readonly string _daten = Path.Combine(Path.GetTempPath(), "planr-wna-" + Guid.NewGuid().ToString("N"));

    public DsWinKassenWnaTests() => DbfTabelle.CacheLeeren();

    public void Dispose()
    {
        DbfTabelle.CacheLeeren();
        try { Directory.Delete(_daten, true); } catch { /* Temp räumt Windows */ }
    }

    static readonly (string, char, int)[] Plan =
    [
        ("PATNR", 'C', 5), ("HKPNR", 'N', 6), ("NAME", 'C', 25), ("ANTRAG", 'D', 8), ("ZUSCHUSS", 'D', 8),
        ("EINGLIED", 'D', 8), ("ABRECH", 'D', 8), ("LETZTEAEND", 'D', 8), ("WNA", 'C', 1), ("DEL", 'C', 1),
    ];

    static string[] Zeile(int nr, string antrag = "", string zuschuss = "", string wna = "N", string abrech = "", string geaendert = "", string eingl = "") =>
        ["7".PadLeft(5), nr.ToString(), "Beispiel", antrag, zuschuss, eingl, abrech, geaendert, wna, ""];

    List<Dictionary<string, object?>> Lesen(params string[][] zeilen)
    {
        TestDbf.Schreiben(Path.Combine(_daten, "PRAX1", "HKPPLAN.DBF"), Plan, zeilen);
        return DsWinHkp.GenehmigtOffen(_daten, null, Enc);
    }

    static Dictionary<string, object?> Nr(List<Dictionary<string, object?>> liste, int nr) =>
        liste.Single(p => Convert.ToInt32(p["number"]) == nr);

    [Fact]
    public void Abgelehnt_und_verarbeitet_kommt_mit_dem_Kennzeichen_und_ohne_Zuschussdatum()
    {
        var p = Nr(Lesen(Zeile(1, antrag: "20260902", wna: "J", geaendert: "20260915")), 1);
        Assert.Equal("J", p["wna"]);
        Assert.Equal("2026-09-02", p["antrag"]);
        Assert.Null(p["genehmigt"]);
        Assert.Equal("2026-09-15", p["geaendert"]);
    }

    [Fact]
    public void Fehlerhaft_und_verarbeitet_sieht_in_den_Feldern_aus_wie_abgelehnt()
    {
        var liste = Lesen(Zeile(1, antrag: "20260902", wna: "J"), Zeile(2, antrag: "20260902", wna: "J"));
        foreach (var feld in new[] { "wna", "antrag", "genehmigt", "eingliederung" })
            Assert.Equal(Nr(liste, 1)[feld], Nr(liste, 2)[feld]);
    }

    [Fact]
    public void Ersetzter_Plan_mit_Zuschussdatum_kommt_mit_dem_Kennzeichen()
    {
        var p = Nr(Lesen(Zeile(3, antrag: "20260501", zuschuss: "20260510", wna: "J")), 3);
        Assert.Equal("J", p["wna"]);
        Assert.Equal("2026-05-10", p["genehmigt"]);
    }

    [Fact]
    public void Kennzeichen_ohne_Datumsfelder_war_nie_bei_der_Kasse_und_kommt_nicht()
    {
        Assert.Empty(Lesen(Zeile(4, wna: "J"), Zeile(5, wna: "N")));
    }

    [Fact]
    public void Ohne_Kennzeichen_bleibt_alles_wie_bisher()
    {
        var liste = Lesen(
            Zeile(6, antrag: "20260902"),
            Zeile(7, antrag: "20260902", zuschuss: "20260910"),
            Zeile(8, antrag: "20260902", zuschuss: "20260910", eingl: "20261001"),
            Zeile(9, antrag: "20260902", zuschuss: "20260910", abrech: "20261101"),
            Zeile(10, antrag: "20260902", wna: "J", abrech: "20261101"));
        Assert.Equal([6, 7, 8], liste.Select(p => Convert.ToInt32(p["number"])).Order());
        Assert.All(liste, p => Assert.Equal("N", p["wna"]));
        Assert.Null(Nr(liste, 6)["genehmigt"]);
        Assert.Equal("2026-10-01", Nr(liste, 8)["eingliederung"]);
    }

    [Fact]
    public void Kennzeichen_kommt_gross_und_unbekannte_Werte_kommen_unveraendert()
    {
        var liste = Lesen(Zeile(11, antrag: "20260902", wna: "j"), Zeile(12, antrag: "20260902", wna: "X"), Zeile(13, antrag: "20260902", wna: ""));
        Assert.Equal("J", Nr(liste, 11)["wna"]);
        Assert.Equal("X", Nr(liste, 12)["wna"]);
        Assert.Equal("", Nr(liste, 13)["wna"]);
    }

    [Fact]
    public void Die_Liste_ist_vollstaendig_auch_ueber_2000_Plaene_und_nennt_die_Gesamtzahl()
    {
        // 3.113 offene Pläne wie im Medical Center: Früher fielen die ältesten 1.113 weg.
        var zeilen = Enumerable.Range(1, 3113).Select(i => Zeile(i, antrag: new DateOnly(2015, 1, 1).AddDays(i).ToString("yyyyMMdd"))).ToArray();
        TestDbf.Schreiben(Path.Combine(_daten, "PRAX1", "HKPPLAN.DBF"), Plan, zeilen);
        var liste = DsWinHkp.GenehmigtOffen(_daten, null, Enc, out var gesamt);
        Assert.Equal(3113, gesamt);
        Assert.Equal(3113, liste.Count);
        Assert.Equal(3113, Convert.ToInt32(liste[0]["number"]));
        Assert.Equal(1, Convert.ToInt32(liste[^1]["number"]));
        Assert.Equal(3113, liste.Select(p => Convert.ToInt32(p["number"])).Distinct().Count());
    }

    [Fact]
    public void Tabelle_ohne_das_Feld_liefert_null_statt_eines_geratenen_Werts()
    {
        var ohne = Plan.Where(f => f.Item1 is not ("WNA" or "LETZTEAEND")).ToArray();
        TestDbf.Schreiben(Path.Combine(_daten, "PRAX1", "HKPPLAN.DBF"), ohne,
            [["7".PadLeft(5), "14", "Beispiel", "20260902", "", "", "", ""]]);
        var p = Nr(DsWinHkp.GenehmigtOffen(_daten, null, Enc), 14);
        Assert.Null(p["wna"]);
        Assert.Null(p["geaendert"]);
        Assert.Equal("2026-09-02", p["antrag"]);
    }
}
