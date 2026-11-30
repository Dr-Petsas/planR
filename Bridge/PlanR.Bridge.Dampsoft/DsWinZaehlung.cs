using System.Diagnostics;
using System.Globalization;
using System.Text;

namespace PlanR.Bridge.Dampsoft;

/// <summary>
/// Zählt, wie DS-Win die Kassenstände der Pläne und die e-health-Dokumente speichert: je Feldbelegung und je Stand
/// eine Anzahl. Gelesen werden nur HKPPLAN, EHEALTHANT und GUIDDAT, Satz für Satz und ohne die Anhänge (Memos).
/// Die Antwort trägt nur Anzahlen, feste Wörter und Kennzeichen aus <see cref="Wert"/>. Namen, Geburtsdaten,
/// Patienten-, Plan- und Antragsnummern und Datumswerte einzelner Pläne werden gelesen, aber nie ausgegeben:
/// Aus diesen Spalten entsteht nur "belegt" oder "nicht belegt", aus einem Vergleich nur "passt" oder "passt nicht".
/// Keine Anzahl zwischen 1 und <see cref="Mindestzahl"/> minus 1 steht in der Antwort, auch nicht als Differenz
/// zweier genannter Zahlen einer Aufteilung.
/// </summary>
public static partial class DsWinZaehlung
{
    public const int Mindestzahl = 5;

    /// <summary>3: nur HKPPLAN, EHEALTHANT und GUIDDAT, satzweise gelesen, ohne Anhänge.</summary>
    public const int Fassung = 3;

    /// <summary>Eine größere Tabelle liest die Zählung nicht; sie meldet sie als zu groß.</summary>
    public const long TabelleHoechstens = 64L * 1024 * 1024;

    /// <summary>Länger liest die Zählung nicht. Sie bricht dann ab, statt den Praxisrechner weiter zu beschäftigen.</summary>
    public static readonly TimeSpan Zeitgrenze = TimeSpan.FromSeconds(20);

    /// <summary>Spalten, deren Inhalt als Kennzeichen in die Antwort darf. Jede andere Spalte zählt höchstens als belegt.</summary>
    static readonly Dictionary<string, string[]> Kennzeichen = new(StringComparer.Ordinal)
    {
        ["HKPPLAN"] = ["STATUS", "WNA", "EHKP", "EXML", "SEND", "GA", "GUEB", "HKP24"],
        ["EHEALTHANT"] = ["TYPE", "SUBTYPE", "STATUS", "VERARB"],
        ["GUIDDAT"] = ["TYPE", "SUBTYPE", "STATUS", "GELESEN", "ARCHIV", "EPASTATUS", "GTYPE", "BEKVART", "KIMINDEX", "PVSWECHSEL"],
    };

    static readonly Dictionary<string, string[]> Belegbar = new(StringComparer.Ordinal)
    {
        ["HKPPLAN"] = ["ANTRAG", "ZUSCHUSS", "EINGLIED", "ABRECH", "GUTACHTER", "USCHRIFT", "LETZTEAEND", "ANTRAGNR", "UANTRAG", "MITNR", "UMITNR", "URHKPNR"],
        ["EHEALTHANT"] = ["PK", "PLANNR", "PRAXIS", "DATUM", "ZEIT", "GUID", "EMLINR", "DATA", "MAILBODY", "EXTFILE"],
        ["GUIDDAT"] =
        [
            "GUID", "PATNR", "PRAXIS", "DATUM", "PNR", "SIGNDATE", "SENDEDAT", "STORNDAT", "TIMEOUTDAT", "DRUCKDAT", "EMLINR", "ANTINR", "PK_ANTWORT",
            "DOKUREF", "STORNOREF", "DATA", "SIGNEDDATA", "ERRORMSG", "SIGSTATUS", "PDF", "FREMDNR",
        ],
    };

    /// <summary>Breiter darf eine Kennzeichen-Spalte nicht sein; sonst gilt sie als Textspalte und wird nicht ausgegeben.</summary>
    const int KennzeichenBreite = 6;

    static bool KennzeichenZeichen(char c) => c is >= '0' and <= '9' or >= 'A' and <= 'Z' or >= 'a' and <= 'z' or 'Ä' or 'Ö' or 'Ü' or 'ä' or 'ö' or 'ü' or 'ß';

    static string Text(object? roh) => roh switch
    {
        null => "",
        bool b => b ? "T" : "F",
        double d => d == Math.Truncate(d) && Math.Abs(d) < 1e15 ? ((long)d).ToString(CultureInfo.InvariantCulture) : "9.9",
        _ => (Convert.ToString(roh, CultureInfo.InvariantCulture) ?? "").Trim(' ', '\0'),
    };

    static string FormVon(string s)
    {
        var form = new char[Math.Min(s.Length, 8)];
        for (var i = 0; i < form.Length; i++)
            form[i] = char.IsDigit(s[i]) ? '9' : char.IsLetter(s[i]) ? 'A' : '?';
        return "form:" + new string(form) + (s.Length > 8 ? "+" : "");
    }

    /// <summary>
    /// Einziger Weg eines Feldinhalts in die Antwort. Höchstens zwei Buchstaben oder Ziffern bleiben, wie sie sind.
    /// Alles Längere wird zur Form: Ziffer 9, Buchstabe A, sonst ?, höchstens acht Zeichen.
    /// </summary>
    public static string Wert(object? roh)
    {
        var s = Text(roh);
        if (s.Length == 0) return "leer";
        return s.Length <= 2 && s.All(KennzeichenZeichen) ? s : FormVon(s);
    }

    /// <summary>Nur die Form, nie der Inhalt: für Spalten, in denen auch ein kurzer Wert eine Nummer sein kann.</summary>
    public static string Form(object? roh)
    {
        var s = Text(roh);
        return s.Length == 0 ? "leer" : FormVon(s);
    }

    /// <summary>
    /// Anzahl für die Antwort. 1 bis Mindestzahl minus 1 wird zu "wenige". Fehlen so wenige zur Gesamtzahl,
    /// wird sie zu "fastAlle": Sonst ließe sich die kleine Zahl ausrechnen.
    /// </summary>
    public static object Knapp(int anzahl, int? gesamt = null) =>
        anzahl > 0 && anzahl < Mindestzahl ? "wenige"
        : gesamt is int g && g - anzahl > 0 && g - anzahl < Mindestzahl ? "fastAlle"
        : anzahl;

    /// <summary>Stoppuhr der ganzen Zählung.</summary>
    sealed class Frist(TimeSpan grenze)
    {
        readonly Stopwatch _uhr = Stopwatch.StartNew();

        public void Pruefen()
        {
            if (_uhr.Elapsed > grenze) throw new TimeoutException("Die Zählung dauert zu lange.");
        }
    }

    /// <summary>Kopf einer Tabelle: Aufbau und Zahl der Sätze. Die Sätze selbst bleiben nicht im Speicher.</summary>
    sealed class Tabelle
    {
        public required string Name;
        public bool Vorhanden;
        public bool ZuGross;
        public Dictionary<string, DbfField> Felder = new(StringComparer.Ordinal);
        public int AktivZahl;
        public int Geloescht;
    }

    static readonly HashSet<byte> Versionen = [0x03, 0x30, 0x31, 0x32, 0x83, 0xF5];

    static bool Voll(FileStream datei, byte[] ziel)
    {
        var gelesen = 0;
        while (gelesen < ziel.Length)
        {
            var r = datei.Read(ziel, gelesen, ziel.Length - gelesen);
            if (r == 0) return false;
            gelesen += r;
        }
        return true;
    }

    /// <summary>Feldliste aus dem Tabellenkopf, mit denselben Regeln wie <see cref="DbfTabelle.Table"/>.</summary>
    static Dictionary<string, DbfField> FelderAus(byte[] beschreibung, int breite)
    {
        var anfaenge = new List<int>();
        for (var i = 0; i < beschreibung.Length; i += 32)
        {
            if (beschreibung[i] == 13) break;
            if (i + 32 > beschreibung.Length) throw new DbfError("Ungültige Feldstruktur.");
            anfaenge.Add(i);
        }
        foreach (var weit in new[] { false, true })
        {
            var felder = new Dictionary<string, DbfField>(StringComparer.Ordinal);
            var ort = 1;
            var ok = true;
            foreach (var i in anfaenge)
            {
                var nul = Array.IndexOf(beschreibung, (byte)0, i, 11);
                var name = Encoding.ASCII.GetString(beschreibung, i, nul < 0 ? 11 : nul - i);
                var art = (char)beschreibung[i + 11];
                int laenge = beschreibung[i + 16], stellen = beschreibung[i + 17];
                if (weit && art == 'C') { laenge += 256 * stellen; stellen = 0; }
                if (felder.ContainsKey(name) || laenge == 0) { ok = false; break; }
                felder[name] = new DbfField(art, ort, laenge, stellen);
                ort += laenge;
            }
            if (ok && ort == breite) return felder;
        }
        throw new DbfError("Unbekannte Satzstruktur.");
    }

    /// <summary>
    /// Liest eine Tabelle Satz für Satz und gibt jeden geltenden Satz an <paramref name="satz"/>. Der Satz steht in
    /// einem Puffer, der beim nächsten Satz überschrieben wird. Gezählt wird ein Satz, wenn <paramref name="satz"/> true meldet.
    /// </summary>
    static Tabelle Lesen(string name, string pfad, string encoding, Frist frist, long hoechstens, Func<Tabelle, byte[], bool> satz)
    {
        var t = new Tabelle { Name = name };
        var vorher = new FileInfo(pfad);
        if (!vorher.Exists) return t;
        t.Vorhanden = true;
        var stand = (vorher.Length, vorher.LastWriteTimeUtc.Ticks);
        using var datei = new FileStream(pfad, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete, 1 << 16, FileOptions.SequentialScan);
        var kopf = new byte[32];
        if (!Voll(datei, kopf) || !Versionen.Contains(kopf[0])) throw new DbfError("Unbekanntes Tabellenformat.");
        var anzahl = BitConverter.ToUInt32(kopf, 4);
        int kopfLaenge = BitConverter.ToUInt16(kopf, 8), breite = BitConverter.ToUInt16(kopf, 10);
        if (kopfLaenge < 33 || breite < 2 || kopfLaenge + (long)anzahl * breite > datei.Length) throw new DbfError("Unvollständige Tabelle.");
        var beschreibung = new byte[kopfLaenge - 32];
        if (!Voll(datei, beschreibung)) throw new DbfError("Ungültige Feldstruktur.");
        t.Felder = FelderAus(beschreibung, breite);
        if (datei.Length > hoechstens)
        {
            t.ZuGross = true;
            return t;
        }
        var zeile = new byte[breite];
        for (uint i = 0; i < anzahl; i++)
        {
            if ((i & 1023) == 0) frist.Pruefen();
            if (!Voll(datei, zeile)) throw new DbfError("Datenquelle wurde während des Lesens geändert.");
            if (!Aktiv(zeile, t.Felder, encoding)) t.Geloescht++;
            else if (satz(t, zeile)) t.AktivZahl++;
        }
        var danach = new FileInfo(pfad);
        if (stand != (danach.Length, danach.LastWriteTimeUtc.Ticks)) throw new DbfError("Datenquelle wurde während des Lesens geändert.");
        return t;
    }

    static bool Aktiv(byte[] zeile, Dictionary<string, DbfField> felder, string encoding)
    {
        try { return DbfTabelle.Active(zeile, felder, encoding); }
        catch { return false; }
    }

    static object? Roh(Tabelle t, byte[] zeile, string feld, string encoding)
    {
        if (!t.Felder.ContainsKey(feld)) return null;
        return DbfTabelle.Value(zeile, t.Felder, feld, encoding);
    }

    /// <summary>Feldinhalt zum Vergleichen innerhalb der Bridge. Geht nie in die Antwort.</summary>
    static string Inhalt(Tabelle t, byte[] zeile, string feld, string encoding)
    {
        try { return Roh(t, zeile, feld, encoding) is { } roh and not bool ? Text(roh) : ""; }
        catch { return ""; }
    }

    static string Kenn(Tabelle t, byte[] zeile, string feld, string encoding)
    {
        if (!t.Felder.TryGetValue(feld, out var f)) return "fehlt";
        if (f.Length > KennzeichenBreite || f.Kind is 'M' or 'B') return "breit";
        try { return Wert(Roh(t, zeile, feld, encoding)); }
        catch { return "unlesbar"; }
    }

    static bool Belegt(Tabelle t, byte[] zeile, string feld, string encoding)
    {
        try
        {
            return Roh(t, zeile, feld, encoding) switch
            {
                null => false,
                string s => s.Length > 0,
                double d => d != 0,
                long l => l != 0,
                bool b => b,
                _ => true,
            };
        }
        catch { return true; }
    }

    static long Ganz(Tabelle t, byte[] zeile, string feld, string encoding)
    {
        try
        {
            return Roh(t, zeile, feld, encoding) switch
            {
                double d when d == Math.Truncate(d) && d > 0 && d < 1e15 => (long)d,
                long l when l > 0 => l,
                string s when long.TryParse(s.Trim(), NumberStyles.None, CultureInfo.InvariantCulture, out var n) && n > 0 => n,
                _ => 0,
            };
        }
        catch { return 0; }
    }

    static int Nummer(Tabelle t, byte[] zeile, string feld, string encoding)
    {
        var n = Ganz(t, zeile, feld, encoding);
        return n < int.MaxValue ? (int)n : 0;
    }

    static DateOnly? Tag(Tabelle t, byte[] zeile, string feld, string encoding)
    {
        try
        {
            return Roh(t, zeile, feld, encoding) is string s
                && DateOnly.TryParseExact(s, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d) ? d : null;
        }
        catch { return null; }
    }

    static string Alter(DateOnly? tag, DateOnly heute)
    {
        if (tag is null) return "ohne";
        var tage = heute.DayNumber - tag.Value.DayNumber;
        return tage <= 92 ? "bis3Monate" : tage <= 366 ? "bis1Jahr" : tage <= 1096 ? "bis3Jahre" : "aelter";
    }

    /// <summary>Kalenderquartal eines Tages gegen das heutige, wie der Filter "Quartal" der Maske: nie ein Datum, nur die Lage.</summary>
    static string Quartal(DateOnly? tag, DateOnly heute)
    {
        if (tag is not { } t) return "ohne";
        var abstand = heute.Year * 4 + (heute.Month - 1) / 3 - (t.Year * 4 + (t.Month - 1) / 3);
        return abstand < 0 ? "spaeter" : abstand == 0 ? "aktuell" : abstand == 1 ? "vorig" : "frueher";
    }

    static string Menge(int n) => n <= 1 ? "eins" : n == 2 ? "zwei" : n == 3 ? "drei" : "mehr";

    static string Klasse(int n) => n <= 0 ? "kein" : Menge(n);

    /// <summary>
    /// Werte ab der Mindestzahl mit Anzahl. Seltenere nur als Liste, mit einer gemeinsamen Anzahl. Bliebe diese
    /// gemeinsame Anzahl unter der Mindestzahl, zählt der kleinste häufige Wert mit hinein ("seltenMit").
    /// </summary>
    public static Dictionary<string, object?> Verteilung(string feld, IEnumerable<string> werte)
    {
        var zaehler = new Dictionary<string, int>(StringComparer.Ordinal);
        foreach (var w in werte) zaehler[w] = zaehler.GetValueOrDefault(w) + 1;
        return Verteilung(feld, zaehler);
    }

    static Dictionary<string, object?> Verteilung(string feld, Dictionary<string, int> zaehler)
    {
        var haeufig = zaehler.Where(e => e.Value >= Mindestzahl).OrderByDescending(e => e.Value).ThenBy(e => e.Key, StringComparer.Ordinal).ToList();
        var selten = zaehler.Where(e => e.Value < Mindestzahl).OrderBy(e => e.Key, StringComparer.Ordinal).ToList();
        var summe = selten.Sum(e => e.Value);
        var mit = new List<string>();
        while (summe > 0 && summe < Mindestzahl && haeufig.Count > 0)
        {
            var kleinster = haeufig[^1];
            haeufig.RemoveAt(haeufig.Count - 1);
            mit.Add(kleinster.Key);
            summe += kleinster.Value;
        }
        mit.Sort(StringComparer.Ordinal);
        return new Dictionary<string, object?>(StringComparer.Ordinal)
        {
            ["feld"] = feld,
            ["werte"] = haeufig.Select(e => (object?)new Dictionary<string, object?>(StringComparer.Ordinal) { ["wert"] = e.Key, ["anzahl"] = e.Value }).ToList(),
            ["selten"] = selten.Select(e => (object?)e.Key).ToList(),
            ["seltenMit"] = mit.Cast<object?>().ToList(),
            ["seltenAnzahl"] = Knapp(summe),
        };
    }

    /// <summary>
    /// Kreuztabelle. Eine Gruppe unter der Mindestzahl verliert Merkmal um Merkmal von hinten (null: nicht
    /// aufgeschlüsselt) und fällt dabei mit anderen kleinen Gruppen zusammen. Bleibt am Ende ein Rest ohne jedes
    /// Merkmal unter der Mindestzahl, nimmt er die kleinsten übrigen Gruppen auf, bis er sie erreicht.
    /// Gemerkt wird je Kombination nur die Anzahl, nicht der einzelne Satz.
    /// </summary>
    public sealed class Kreuz(string[] merkmale)
    {
        readonly Dictionary<string, (object?[] Merkmale, int Anzahl)> _zaehler = new(StringComparer.Ordinal);

        static string Schluessel(object?[] k) =>
            string.Join('\u001f', k.Select(x => x switch { null => "\u0000", bool b => b ? "\u0001" : "\u0002", _ => Convert.ToString(x, CultureInfo.InvariantCulture) }));

        static void Zu(Dictionary<string, (object?[] Merkmale, int Anzahl)> ziel, object?[] k, int n)
        {
            var s = Schluessel(k);
            ziel[s] = ziel.TryGetValue(s, out var alt) ? (alt.Merkmale, alt.Anzahl + n) : (k, n);
        }

        public void Dazu(params object?[] k)
        {
            if (k.Length != merkmale.Length) throw new ArgumentException("Zahl der Merkmale passt nicht.", nameof(k));
            Zu(_zaehler, k, 1);
        }

        public Dictionary<string, object?> Aus()
        {
            var zaehler = new Dictionary<string, (object?[] Merkmale, int Anzahl)>(_zaehler, StringComparer.Ordinal);
            for (var d = merkmale.Length - 1; d >= 0; d--)
            {
                var klein = zaehler.Where(e => e.Value.Anzahl < Mindestzahl).ToList();
                if (klein.Count == 0) break;
                foreach (var e in klein)
                {
                    zaehler.Remove(e.Key);
                    var k = (object?[])e.Value.Merkmale.Clone();
                    k[d] = null;
                    Zu(zaehler, k, e.Value.Anzahl);
                }
            }
            var rest = Schluessel(new object?[merkmale.Length]);
            while (zaehler.TryGetValue(rest, out var r) && r.Anzahl < Mindestzahl && zaehler.Count > 1)
            {
                var kleinste = zaehler.Where(e => e.Key != rest).OrderBy(e => e.Value.Anzahl).ThenBy(e => e.Key, StringComparer.Ordinal).First();
                zaehler.Remove(kleinste.Key);
                zaehler[rest] = (r.Merkmale, r.Anzahl + kleinste.Value.Anzahl);
            }
            var aus = zaehler.Values.OrderByDescending(g => g.Anzahl).ThenBy(g => Schluessel(g.Merkmale), StringComparer.Ordinal).Select(g =>
            {
                var o = new Dictionary<string, object?>(StringComparer.Ordinal);
                for (var i = 0; i < merkmale.Length; i++) o[merkmale[i]] = g.Merkmale[i];
                o["anzahl"] = Knapp(g.Anzahl);
                return (object?)o;
            }).ToList();
            return new Dictionary<string, object?>(StringComparer.Ordinal) { ["merkmale"] = merkmale.Cast<object?>().ToList(), ["zeilen"] = aus };
        }
    }

    public static Dictionary<string, object?> Gruppen(string[] merkmale, IEnumerable<object?[]> zeilen)
    {
        var kreuz = new Kreuz(merkmale);
        foreach (var z in zeilen) kreuz.Dazu(z);
        return kreuz.Aus();
    }

    /// <summary>Kennzeichen und Belegung der Spalten einer Tabelle, über alle gelesenen Sätze.</summary>
    sealed class Spalten(string tabelle)
    {
        readonly Dictionary<string, Dictionary<string, int>> _werte =
            Kennzeichen[tabelle].ToDictionary(f => f, _ => new Dictionary<string, int>(StringComparer.Ordinal), StringComparer.Ordinal);
        readonly Dictionary<string, int> _belegt = Belegbar[tabelle].ToDictionary(f => f, _ => 0, StringComparer.Ordinal);

        public int Aktiv { get; private set; }

        public void Dazu(Tabelle t, byte[] zeile, string encoding)
        {
            Aktiv++;
            foreach (var feld in Kennzeichen[tabelle])
            {
                var w = Kenn(t, zeile, feld, encoding);
                _werte[feld][w] = _werte[feld].GetValueOrDefault(w) + 1;
            }
            foreach (var feld in Belegbar[tabelle])
                if (Belegt(t, zeile, feld, encoding)) _belegt[feld]++;
        }

        public List<object?> Werte() => Kennzeichen[tabelle].Select(feld => (object?)Verteilung(feld, _werte[feld])).ToList();

        public List<object?> Belegung(Tabelle kopf) =>
            Belegbar[tabelle].Where(kopf.Felder.ContainsKey).Select(feld => (object?)new Dictionary<string, object?>(StringComparer.Ordinal)
            {
                ["feld"] = feld, ["anzahl"] = Knapp(_belegt[feld], Aktiv),
            }).ToList();
    }

    /// <param name="mitWeiteren">Auch die Felder, die die Zählung nicht beim Namen kennt, mit Art und Länge.</param>
    static Dictionary<string, object?> Kopf(Tabelle t, bool mitWeiteren)
    {
        var bekannt = Kennzeichen[t.Name].Concat(Belegbar[t.Name]).Distinct(StringComparer.Ordinal).ToList();
        var weitere = t.Felder.Where(e => !bekannt.Contains(e.Key, StringComparer.Ordinal)).OrderBy(e => e.Value.Offset).ToList();
        return new Dictionary<string, object?>(StringComparer.Ordinal)
        {
            ["tabelle"] = t.Name,
            ["vorhanden"] = t.Vorhanden,
            ["zuGross"] = t.ZuGross,
            ["saetze"] = Knapp(t.AktivZahl),
            ["geloescht"] = Knapp(t.Geloescht),
            ["felder"] = bekannt.Where(t.Felder.ContainsKey).Select(n => (object?)new Dictionary<string, object?>(StringComparer.Ordinal)
            {
                ["feld"] = n, ["art"] = Wert(t.Felder[n].Kind.ToString()), ["laenge"] = t.Felder[n].Length,
            }).ToList(),
            ["fehlen"] = bekannt.Where(n => !t.Felder.ContainsKey(n)).Cast<object?>().ToList(),
            ["weitereFelder"] = weitere.Count,
            // Die übrigen Felder ohne Namen: Art und Länge zeigen, ob es zum Beispiel ein Feld für die Uhrzeit gibt.
            ["weitere"] = (mitWeiteren ? weitere : []).Select(e => (object?)new Dictionary<string, object?>(StringComparer.Ordinal)
            {
                ["art"] = Wert(e.Value.Kind.ToString()), ["laenge"] = e.Value.Length,
            }).ToList(),
        };
    }

    static void Mischen(Tabelle ziel, Tabelle teil)
    {
        ziel.Vorhanden |= teil.Vorhanden;
        ziel.ZuGross |= teil.ZuGross;
        ziel.AktivZahl += teil.AktivZahl;
        ziel.Geloescht += teil.Geloescht;
        foreach (var (n, f) in teil.Felder) ziel.Felder.TryAdd(n, f);
    }

    static Dictionary<string, object?> Mengen(Dictionary<string, int> m) => m.ToDictionary(e => e.Key, e => (object?)Knapp(e.Value), StringComparer.Ordinal);

    static Dictionary<string, int> LeereMengen() => new(StringComparer.Ordinal) { ["eins"] = 0, ["zwei"] = 0, ["drei"] = 0, ["mehr"] = 0 };

    static int PraxisVon(Tabelle t, byte[] zeile, string encoding)
    {
        try { return DsWinPfad.PraxisNummer(Roh(t, zeile, "PRAXIS", encoding)); }
        catch { return 1; }
    }

    static bool Erlaubt(Tabelle t, byte[] zeile, HashSet<int>? praxen, string encoding) =>
        praxen is null || !t.Felder.ContainsKey("PRAXIS") || praxen.Contains(PraxisVon(t, zeile, encoding));

    /// <param name="zeit">Zeitgrenze der ganzen Zählung; ohne Angabe <see cref="Zeitgrenze"/>.</param>
    /// <param name="hoechstens">Größte Tabelle in Bytes, die gelesen wird; ohne Angabe <see cref="TabelleHoechstens"/>.</param>
    /// <exception cref="TimeoutException">Die Zeitgrenze ist überschritten.</exception>
    public static Dictionary<string, object?> Zaehlen(string dataRoot, HashSet<int>? praxen, string encoding, DateOnly? heute = null, TimeSpan? zeit = null, long? hoechstens = null)
    {
        var tag = heute ?? DateOnly.FromDateTime(DateTime.Now);
        var frist = new Frist(zeit ?? Zeitgrenze);
        var grenze = hoechstens ?? TabelleHoechstens;

        var planKopf = new Tabelle { Name = "HKPPLAN" };
        var planSpalten = new Spalten("HKPPLAN");
        var planKreuz = new Kreuz(["abrechnung", "zuschuss", "antrag", "wna", "ehkp", "antragsnummer", "ursprung", "eingliederung", "gutachter", "alter"]);
        var plaene = new Plaene();
        var ordner = 0;
        for (var n = 1; n <= 9; n++)
        {
            if (praxen is not null && !praxen.Contains(n)) continue;
            var dir = Path.Combine(dataRoot, $"PRAX{n}");
            if (!Directory.Exists(dir)) continue;
            ordner++;
            var praxis = n;
            Mischen(planKopf, Lesen("HKPPLAN", Path.Combine(dir, "HKPPLAN.DBF"), encoding, frist, grenze, (t, z) =>
            {
                planSpalten.Dazu(t, z, encoding);
                var antrag = Tag(t, z, "ANTRAG", encoding);
                var zuschuss = Tag(t, z, "ZUSCHUSS", encoding);
                var abrechnung = Belegt(t, z, "ABRECH", encoding);
                var wna = Kenn(t, z, "WNA", encoding);
                var ehkp = Kenn(t, z, "EHKP", encoding);
                var antragsnummer = Belegt(t, z, "ANTRAGNR", encoding);
                planKreuz.Dazu(
                    abrechnung,
                    zuschuss is not null,
                    antrag is not null,
                    wna,
                    ehkp,
                    antragsnummer,
                    Belegt(t, z, "URHKPNR", encoding) || Belegt(t, z, "UANTRAG", encoding),
                    Belegt(t, z, "EINGLIED", encoding),
                    Belegt(t, z, "GUTACHTER", encoding),
                    Alter(zuschuss ?? antrag, tag));
                plaene.Dazu(new PlanInfo
                {
                    Praxis = praxis, Nummer = Nummer(t, z, "HKPNR", encoding), Patient = Patient(Inhalt(t, z, "PATNR", encoding)),
                    Antragsnummer = Inhalt(t, z, "ANTRAGNR", encoding), Ursprung = Inhalt(t, z, "UANTRAG", encoding),
                    Abrechnung = abrechnung, Zuschuss = zuschuss is not null, Wna = wna, Ehkp = ehkp, AntragsnummerDa = antragsnummer,
                });
                return true;
            }));
        }

        var ehealth = Ehealth(dataRoot, praxen, plaene, encoding, tag, frist, grenze);

        return new Dictionary<string, object?>(StringComparer.Ordinal)
        {
            ["fassung"] = Fassung,
            ["mindestzahl"] = Mindestzahl,
            ["praxisordner"] = ordner,
            // Der Plan hat über 200 weitere Felder; sie helfen hier nicht.
            ["tabellen"] = new List<object?> { Kopf(planKopf, false), Kopf(ehealth.AntwortKopf, true), Kopf(ehealth.DokumentKopf, true) },
            ["plaene"] = new Dictionary<string, object?>(StringComparer.Ordinal)
            {
                ["aktiv"] = Knapp(planSpalten.Aktiv),
                ["werte"] = planSpalten.Werte(),
                ["belegt"] = planSpalten.Belegung(planKopf),
                ["gruppen"] = planKreuz.Aus(),
                ["ehealth"] = ehealth.Plaene,
            },
            ["antworten"] = ehealth.Antworten,
            ["dokumente"] = ehealth.Dokumente,
        };
    }
}
