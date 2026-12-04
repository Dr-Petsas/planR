using PlanR.Bridge.Dens;
using Xunit;

namespace PlanR.Bridge.Tests;

/// <summary>
/// Praxis Ackermann (04.12.2026): DENSoffice mit zwei Mandanten (User, User_Ti). Der gewählte Mandant steht in
/// der Profil-ini, die DENSoffice beim Anmelden schreibt; die Bridge soll ihm folgen.
/// </summary>
public class DensMandantTests
{
    static string Ordner()
    {
        var d = Path.Combine(Path.GetTempPath(), "planr-dens-mandant-" + Guid.NewGuid().ToString("N")[..8]);
        Directory.CreateDirectory(d);
        return d;
    }

    static string Bank(string wurzel, string name)
    {
        var b = Path.Combine(wurzel, name);
        Directory.CreateDirectory(b);
        File.WriteAllText(Path.Combine(b, "DENSOF.DBD"), "x");
        return b;
    }

    static (string Modul, string Zentral) Umgebung(string wurzel, string zentralName = "DensZtrl")
    {
        var modul = Path.Combine(wurzel, "Module");
        Directory.CreateDirectory(modul);
        File.WriteAllText(Path.Combine(modul, "rdme8.dll"), "x");
        var zentral = Path.Combine(wurzel, zentralName);
        Directory.CreateDirectory(Path.Combine(zentral, "DB"));
        File.WriteAllText(Path.Combine(zentral, "DB", "sysdat.ini"), "[DENS-OFFICE]\r\nLockmanagerTyp=3\r\n");
        return (modul, zentral);
    }

    static string Ini(string pfad, int aktuell, string modul, string zentral, params (string Name, string Bank)[] mandanten)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(pfad)!);
        var z = new List<string> { "[DENS-OFFICE]", "#ZENTRALPATH=C:\\gibt\\es\\nicht", $"ZENTRALPATH={zentral}", $"MODULPATH={modul}", "[MANDANTEN]", $"ANZAHL={mandanten.Length}", $"AKTUELL={aktuell}" };
        for (var i = 0; i < mandanten.Length; i++)
        {
            z.Add($"NAME{i + 1}={mandanten[i].Name}");
            z.Add($"DBPATH{i + 1}={mandanten[i].Bank}");
        }
        z.Add("[GRUNDZUSTAND]");
        File.WriteAllLines(pfad, z, DensPfad.Cp1252);
        return pfad;
    }

    [Fact]
    public void ProfilIniMitUserTi_liefertDatenbankUndZentralpfadDesGewaehltenMandanten()
    {
        var w = Ordner();
        var (modul, zentralTi) = Umgebung(w, "DensZtrl_TI_Bank");
        var user = Bank(w, "Bank");
        var ti = Bank(w, "Bank_TI_Bank");
        var ini = Ini(Path.Combine(w, "Frank", "DENSoffice.ini"), 2, modul, zentralTi, ("User", user), ("User_Ti", ti));

        var cfg = DensPfad.Aufloesen(ini);

        Assert.Equal(ti, cfg.Bank);
        Assert.Equal("2", cfg.Tenant);
        Assert.Equal(Path.Combine(zentralTi, "DB", "sysdat.ini"), cfg.Sysdat);
        Assert.Equal("User_Ti", DensPfad.MandantName(cfg));
    }

    [Fact]
    public void AngemeldeteIni_nimmtDieErsteBrauchbare_undUeberspringtKaputte()
    {
        var w = Ordner();
        var (modul, zentral) = Umgebung(w);
        var user = Bank(w, "Bank");
        var ti = Bank(w, "Bank_TI_Bank");
        var kaputt = Ini(Path.Combine(w, "a", "DENSoffice.ini"), 2, modul, zentral, ("User", user), ("User_Ti", Path.Combine(w, "fehlt")));
        var gut = Ini(Path.Combine(w, "b", "DENSoffice.ini"), 2, modul, zentral, ("User", user), ("User_Ti", ti));
        var alt = Ini(Path.Combine(w, "c", "DENSoffice.ini"), 1, modul, zentral, ("User", user));

        Assert.Equal(gut, DensPfad.AngemeldeteIni(new[] { kaputt, gut, alt }));
        Assert.Equal(alt, DensPfad.AngemeldeteIni(new[] { alt, gut }));
    }

    [Fact]
    public void AngemeldeteIni_ohneBrauchbareProfilIni_null_dannGiltAgentJson()
    {
        var w = Ordner();
        var (modul, _) = Umgebung(w);
        var user = Bank(w, "Bank");
        var ohneSysdat = Ini(Path.Combine(w, "a", "DENSoffice.ini"), 1, modul, Path.Combine(w, "keinZentral"), ("User", user));

        Assert.Null(DensPfad.AngemeldeteIni(new[] { ohneSysdat, Path.Combine(w, "gibtsnicht.ini") }));
        Assert.Null(DensPfad.AngemeldeteIni(Array.Empty<string>()));
    }

    [Fact]
    public void Connector_wechseltDieDatenbank_wennInDensofficeEinAndererMandantGewaehltWird()
    {
        var w = Ordner();
        var (modul, zentral) = Umgebung(w);
        var user = Bank(w, "Bank");
        var ti = Bank(w, "Bank_TI_Bank");
        var ini = Ini(Path.Combine(w, "p", "DENSoffice.ini"), 1, modul, zentral, ("User", user), ("User_Ti", ti));
        var vorher = Environment.GetEnvironmentVariable("DENS_OFFICE_INI");
        Environment.SetEnvironmentVariable("DENS_OFFICE_INI", ini);
        try
        {
            var meldungen = new List<string>();
            var dens = new DensConnector() { Meldung = meldungen.Add };
            Assert.Equal(user, dens.BankPfad);

            dens.MandantNachfuehren();
            Assert.Empty(meldungen);

            Ini(ini, 2, modul, zentral, ("User", user), ("User_Ti", ti));
            dens.MandantNachfuehren();
            Assert.Equal(ti, dens.BankPfad);
            Assert.Equal(Path.Combine(ti, "PATIENT.DAT"), dens.PatientDatei);
            Assert.Single(meldungen);
            Assert.Contains("User_Ti", meldungen[0]);

            // Mit festem Patientenpfad (Tests, Probe) bleibt die Datenbank, wie sie ist.
            var fest = new DensConnector(Path.Combine(user, "PATIENT.DAT"));
            fest.MandantNachfuehren();
            Assert.Equal(user, fest.BankPfad);
        }
        finally { Environment.SetEnvironmentVariable("DENS_OFFICE_INI", vorher); }
    }

    [Fact]
    public void ProfilInis_zuletztGeschriebeneZuerst()
    {
        var liste = DensPfad.ProfilInis();
        for (var i = 1; i < liste.Count; i++)
            Assert.True(File.GetLastWriteTimeUtc(liste[i - 1]) >= File.GetLastWriteTimeUtc(liste[i]));
    }
}
