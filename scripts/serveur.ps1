# Serveur local de Piano Coach. ASCII uniquement (Windows PowerShell 5.1).
# Le port 8765 ne change jamais : la progression est liee a cette adresse.
param([switch]$SansNavigateur)

$adresse = 'http://localhost:8765/'
$racine = (Resolve-Path (Join-Path $PSScriptRoot '..\app')).Path
$types = @{
    '.html' = 'text/html; charset=utf-8'
    '.js'   = 'text/javascript; charset=utf-8'
    '.css'  = 'text/css; charset=utf-8'
    '.json' = 'application/json; charset=utf-8'
    '.svg'  = 'image/svg+xml'
    '.png'  = 'image/png'
    '.ico'  = 'image/x-icon'
}

$serveur = New-Object System.Net.HttpListener
$serveur.Prefixes.Add($adresse)
try {
    $serveur.Start()
} catch {
    # deja lance : on ouvre simplement le navigateur
    if (-not $SansNavigateur) { Start-Process $adresse }
    exit
}
if (-not $SansNavigateur) { Start-Process $adresse }

while ($serveur.IsListening) {
    $contexte = $serveur.GetContext()
    try {
        $reponse = $contexte.Response
        $chemin = [Uri]::UnescapeDataString($contexte.Request.Url.AbsolutePath).TrimStart('/')
        if ($chemin -eq '') { $chemin = 'index.html' }
        $fichier = [IO.Path]::GetFullPath((Join-Path $racine $chemin))
        $autorise = $fichier.StartsWith($racine + '\', [StringComparison]::OrdinalIgnoreCase)
        if ($autorise -and (Test-Path -LiteralPath $fichier -PathType Leaf)) {
            $octets = [IO.File]::ReadAllBytes($fichier)
            $type = $types[[IO.Path]::GetExtension($fichier).ToLower()]
            if ($type) { $reponse.ContentType = $type }
            $reponse.Headers.Add('Cache-Control', 'no-cache')
            $reponse.ContentLength64 = $octets.Length
            $reponse.OutputStream.Write($octets, 0, $octets.Length)
        } else {
            $reponse.StatusCode = 404
        }
    } catch {
        # le navigateur a abandonne la requete : on continue
    } finally {
        try { $contexte.Response.Close() } catch {}
    }
}
