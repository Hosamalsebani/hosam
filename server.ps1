# شغّل خادم محلي وافتح المتصفح تلقائيًا
param(
  [int]$Port = 5500
)
Set-Location "c:\Users\dell\alfazea-website"
$Url = "http://localhost:$Port"
Start-Process $Url
python -c "import http.server, socketserver; socketserver.TCPServer(('127.0.0.1', $Port), http.server.SimpleHTTPRequestHandler).serve_forever()"