using System.Diagnostics;
using System.Text;

namespace PlanR.Bridge.Dampsoft;

public static partial class DsWinZaehlung
{
    /// <summary>Mehr als so viel liest die Zählung aus einem Memo nicht.</summary>
    const int MemoHoechstens = 2 * 1024 * 1024;

    /// <summary>Kürzere Antragsnummern sucht die Zählung nicht in Texten: Sie träfen zufällig.</summary>
    const int AntragsnummerMindestens = 8;

    /// <summary>Memo-Datei (.FPT) neben einer Tabelle. Nur lesen, geteilt geöffnet wie die Tabellen selbst.</summary>
    sealed class Memo : IDisposable
    {
        readonly FileStream? _datei;
        readonly int _block;

        public Memo(string dbfPfad)
        {
            var pfad = Path.ChangeExtension(dbfPfad, ".FPT");
            if (!File.Exists(pfad)) return;
            try
            {
                _datei = new FileStream(pfad, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
                var kopf = new byte[8];
                if (_datei.Read(kopf, 0, 8) == 8) _block = (kopf[6] << 8) | kopf[7];
            }
            catch (IOException) { _datei = null; }
        }

        public bool Vorhanden => _datei is not null && _block > 0;

        public byte[]? Lesen(long zeiger)
        {
            if (!Vorhanden || zeiger <= 0) return null;
            try
            {
                var ort = zeiger * _block;
                if (ort + 8 > _datei!.Length) return null;
                _datei.Seek(ort, SeekOrigin.Begin);
                var kopf = new byte[8];
                if (_datei.Read(kopf, 0, 8) != 8) return null;
                long laenge = ((long)kopf[4] << 24) | ((long)kopf[5] << 16) | ((long)kopf[6] << 8) | kopf[7];
                laenge = Math.Min(Math.Min(laenge, MemoHoechstens), _datei.Length - ort - 8);
                if (laenge <= 0) return [];
                var daten = new byte[laenge];
                var gelesen = 0;
                while (gelesen < daten.Length)
                {
                    var r = _datei.Read(daten, gelesen, daten.Length - gelesen);
                    if (r == 0) break;
                    gelesen += r;
                }
                if (gelesen != daten.Length) Array.Resize(ref daten, gelesen);
                return daten;
            }
            catch (IOException) { return null; }
        }

        public void Dispose() => _datei?.Dispose();
    }

    /// <summary>
    /// Sucht die Antragsnummern der Pläne in einem Text. Die Nummern bleiben in der Bridge: Heraus kommt nur,
    /// zu welchem Plan ein Text gehört, und daraus eine Anzahl.
    /// </summary>
    sealed class Suche
    {
        readonly bool[] _anfang = new bool[65536];
        readonly Dictionary<uint, List<byte[]>> _nach = [];
        readonly HashSet<string> _bekannt = new(StringComparer.Ordinal);

        public int Anzahl => _bekannt.Count;

        public static bool Suchbar(string nummer) =>
            nummer.Length >= AntragsnummerMindestens && nummer.All(c => c is > ' ' and <= '~');

        public void Dazu(string nummer)
        {
            if (!Suchbar(nummer) || !_bekannt.Add(nummer)) return;
            var b = Encoding.ASCII.GetBytes(nummer);
            _anfang[(b[0] << 8) | b[1]] = true;
            var k = Kopf(b, 0);
            if (!_nach.TryGetValue(k, out var liste)) _nach[k] = liste = [];
            liste.Add(b);
        }

        static uint Kopf(ReadOnlySpan<byte> b, int i) => ((uint)b[i] << 24) | ((uint)b[i + 1] << 16) | ((uint)b[i + 2] << 8) | b[i + 3];

        public void Finden(ReadOnlySpan<byte> daten, HashSet<string> treffer)
        {
            if (_bekannt.Count == 0) return;
            for (var i = 0; i + AntragsnummerMindestens <= daten.Length; i++)
            {
                if (!_anfang[(daten[i] << 8) | daten[i + 1]]) continue;
                if (!_nach.TryGetValue(Kopf(daten, i), out var liste)) continue;
                foreach (var n in liste)
                    if (i + n.Length <= daten.Length && daten.Slice(i, n.Length).SequenceEqual(n))
                        treffer.Add(Encoding.ASCII.GetString(n));
            }
        }
    }

    static bool Base64Zeichen(byte b) => b is >= (byte)'A' and <= (byte)'Z' or >= (byte)'a' and <= (byte)'z' or >= (byte)'0' and <= (byte)'9' or (byte)'+' or (byte)'/';

    /// <summary>Base64-Blöcke eines Texts, entschlüsselt: Anhänge einer Mail stehen so im Memo.</summary>
    static List<byte[]> Base64Teile(byte[] d)
    {
        var teile = new List<byte[]>();
        var i = 0;
        while (i < d.Length)
        {
            if (!Base64Zeichen(d[i])) { i++; continue; }
            var zeichen = new List<char>();
            var umbrueche = 0;
            while (i < d.Length)
            {
                if (Base64Zeichen(d[i])) { zeichen.Add((char)d[i]); umbrueche = 0; i++; }
                else if (d[i] == 10) { if (++umbrueche > 1) break; i++; }
                else if (d[i] == 13) i++;
                else break;
            }
            var fuell = 0;
            while (i < d.Length && d[i] == (byte)'=' && fuell < 2) { fuell++; i++; }
            if (zeichen.Count < 64) continue;
            var lang = zeichen.Count - zeichen.Count % 4;
            if (zeichen.Count % 4 != 0 && (zeichen.Count + fuell) % 4 == 0)
            {
                for (var f = 0; f < fuell; f++) zeichen.Add('=');
                lang = zeichen.Count;
            }
            try { teile.Add(Convert.FromBase64CharArray([.. zeichen], 0, lang)); }
            catch (FormatException) { /* kein Base64 */ }
        }
        return teile;
    }

    /// <summary>Stoppuhr für das Lesen der Memos: Die Zählung soll den Praxisrechner nicht minutenlang beschäftigen.</summary>
    sealed class Frist(TimeSpan grenze)
    {
        readonly Stopwatch _uhr = Stopwatch.StartNew();
        public bool Abgelaufen { get; private set; }
        public bool Offen()
        {
            if (!Abgelaufen && _uhr.Elapsed > grenze) Abgelaufen = true;
            return !Abgelaufen;
        }
    }

    static void Durchsuchen(Suche suche, byte[] daten, HashSet<string> treffer, int tiefe = 0)
    {
        suche.Finden(daten, treffer);
        if (tiefe >= 2) return;
        foreach (var teil in Base64Teile(daten)) Durchsuchen(suche, teil, treffer, tiefe + 1);
    }

    static bool Beginnt(ReadOnlySpan<byte> d, string wort)
    {
        if (d.Length < wort.Length) return false;
        for (var i = 0; i < wort.Length; i++)
            if (char.ToLowerInvariant((char)d[i]) != wort[i]) return false;
        return true;
    }

    /// <summary>Was in einem Memo steht, als festes Wort. Der Inhalt selbst geht nicht in die Antwort.</summary>
    static string MemoArt(byte[]? daten)
    {
        if (daten is null) return "leer";
        ReadOnlySpan<byte> d = daten;
        if (d.Length >= 3 && d[0] == 0xEF && d[1] == 0xBB && d[2] == 0xBF) d = d[3..];
        while (d.Length > 0 && d[0] is 32 or 9 or 13 or 10) d = d[1..];
        if (d.Length == 0) return "leer";
        if (d[0] == (byte)'<') return "xml";
        if (d[0] == (byte)'{') return "json";
        if (Beginnt(d, "%pdf")) return "pdf";
        if (Beginnt(d, "pk\u0003\u0004")) return "zip";
        foreach (var kopf in new[] { "return-path:", "received:", "from:", "to:", "date:", "subject:", "message-id:", "mime-version:", "content-type:", "x-" })
            if (Beginnt(d, kopf)) return "mail";
        var probe = d[..Math.Min(d.Length, 2000)];
        int druckbar = 0, base64 = 0;
        foreach (var b in probe)
        {
            if (b is >= 32 and < 127 or 9 or 10 or 13) druckbar++;
            if (Base64Zeichen(b) || b is 13 or 10 or (byte)'=') base64++;
        }
        if (base64 == probe.Length && probe.Length >= 64) return "base64";
        return druckbar * 10 >= probe.Length * 9 ? "text" : "binaer";
    }
}
