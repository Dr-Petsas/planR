using PlanR.Bridge.Dens;
using Xunit;

namespace PlanR.Bridge.Tests;

/// <summary>
/// Liste „Bei der Kasse“ aus DENSoffice: Alle offenen Pläne kommen mit, nicht nur die 2.000 neuesten, und die Antwort
/// nennt die Gesamtzahl, damit PlanR eine gekürzte Liste erkennt. Erfundene Daten.
/// </summary>
public class DensOffenListeTests
{
    /// <summary>Eine Zeile, wie DensNative sie für „open-plans“ liefert. Leere Datumsfelder kommen als null oder "".</summary>
    static Dictionary<string, object?> Zeile(int patient, int nummer, string? antrag, string? genehmigt, string? datum = "2020-01-01") => new()
    {
        ["patient"] = patient.ToString(), ["number"] = nummer, ["title"] = "Plan", ["name"] = "Beispiel", ["vorname"] = "Erika",
        ["date"] = datum, ["antrag"] = antrag, ["genehmigt"] = genehmigt, ["kind"] = 2,
    };

    static string Tag(int n) => new DateOnly(2015, 1, 1).AddDays(n).ToString("yyyy-MM-dd");

    static Dictionary<string, object?> Aus(object? zeile) => Assert.IsType<Dictionary<string, object?>>(zeile);

    [Fact]
    public void Die_Liste_ist_vollstaendig_auch_ueber_2000_Plaene_und_nennt_die_Gesamtzahl()
    {
        // Älteste zuerst hineingegeben: Die Liste dreht sie um.
        var rows = Enumerable.Range(1, 3113).Select(n => Zeile(n, n % 30000, null, Tag(n))).ToList();

        var items = DensConnector.OffenListe(rows, out var gesamt);

        Assert.Equal(3113, gesamt);
        Assert.Equal(3113, items.Count);
        Assert.Equal(Tag(3113), Aus(items[0])["genehmigt"]);
        Assert.Equal(Tag(1), Aus(items[^1])["genehmigt"]);
        Assert.Equal("1", Aus(items[^1])["patient"]);
    }

    [Fact]
    public void Ueber_der_Sicherung_wird_gekuerzt_und_die_Gesamtzahl_sagt_es()
    {
        var mehr = DensConnector.OffenHoechstens + 7;
        var rows = Enumerable.Range(1, mehr).Select(n => Zeile(n, 1, null, Tag(n)));

        var items = DensConnector.OffenListe(rows, out var gesamt);

        Assert.Equal(mehr, gesamt);
        Assert.Equal(DensConnector.OffenHoechstens, items.Count);
        // Es fehlen die ältesten, nicht die neuesten.
        Assert.Equal(Tag(mehr), Aus(items[0])["genehmigt"]);
        Assert.Equal(Tag(8), Aus(items[^1])["genehmigt"]);
    }

    [Fact]
    public void Sortiert_nach_Bewilligung_sonst_Antrag_dann_Plannummer_absteigend()
    {
        var rows = new[]
        {
            Zeile(1, 3, "2026-01-10", null),
            Zeile(2, 5, "2025-01-01", "2026-03-01"),
            Zeile(3, 7, null, "2026-01-10"),
            Zeile(4, 9, "", ""),
        };

        var items = DensConnector.OffenListe(rows, out var gesamt).Select(Aus).ToList();

        Assert.Equal(4, gesamt);
        Assert.Equal(["2", "3", "1", "4"], items.Select(i => Convert.ToString(i["patient"])));
    }

    [Fact]
    public void Leere_Datumsfelder_werden_null_und_nur_die_Felder_der_Liste_gehen_mit()
    {
        var items = DensConnector.OffenListe([Zeile(1, 3, "", "2026-03-01", datum: "")], out _);

        var zeile = Aus(Assert.Single(items));
        Assert.Null(zeile["antrag"]);
        Assert.Null(zeile["date"]);
        Assert.Null(zeile["eingliederung"]);
        Assert.Equal("2026-03-01", zeile["genehmigt"]);
        Assert.Equal(["patient", "number", "title", "name", "vorname", "date", "antrag", "genehmigt", "eingliederung", "kassenplan"], zeile.Keys);
    }

    [Fact]
    public void Die_Zeile_nennt_weder_eHKP_noch_Antragsnummer()
    {
        // DENSoffice schreibt die Antragsnummer auch ohne Versand in den Plan. Sie belegt dort nichts,
        // also geht die Angabe nicht mit, und PlanR liest den Stand wie bisher aus dem Bewilligungsdatum.
        var zeile = Aus(Assert.Single(DensConnector.OffenListe([Zeile(1, 3, "2026-02-01", "2026-03-01")], out _)));
        Assert.False(zeile.ContainsKey("ehkp"));
        Assert.False(zeile.ContainsKey("antragsnummer"));
    }

    [Fact]
    public void Ein_Privatplan_mit_Bewilligungsdatum_ist_kein_Kassenplan()
    {
        var privat = Zeile(1, 3, null, "2026-03-01");
        privat["kind"] = 0;
        var ohneArt = Zeile(3, 4, null, "2026-03-03");
        ohneArt.Remove("kind");

        var items = DensConnector.OffenListe([privat, Zeile(2, 5, null, "2026-03-02"), ohneArt], out var gesamt).Select(Aus).ToList();

        // Die Bridge lässt keine Zeile weg; was in der Liste steht, entscheidet PlanR.
        Assert.Equal(3, gesamt);
        Assert.Equal(false, items.Single(i => Convert.ToString(i["patient"]) == "1")["kassenplan"]);
        Assert.Equal(true, items.Single(i => Convert.ToString(i["patient"]) == "2")["kassenplan"]);
        Assert.Null(items.Single(i => Convert.ToString(i["patient"]) == "3")["kassenplan"]);
    }

    [Fact]
    public void Keine_Plaene_ergeben_eine_leere_Liste_mit_Gesamtzahl_null()
    {
        var items = DensConnector.OffenListe([], out var gesamt);

        Assert.Empty(items);
        Assert.Equal(0, gesamt);
    }
}
