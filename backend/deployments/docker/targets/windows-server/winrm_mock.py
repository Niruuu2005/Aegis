#!/usr/bin/env python3
"""
Lightweight WS-Management / WinRM HTTP Mock Service for Aegis SCM Device Target
Listens on port 5985 (HTTP WinRM) and responds to WS-Management Identify and Ping requests.
"""

from http.server import HTTPServer, BaseHTTPRequestHandler
import sys

IDENTIFY_RESPONSE = """<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope" xmlns:wsmid="http://schemas.dmtf.org/wbem/wsman/1/wsman/identity">
  <s:Header/>
  <s:Body>
    <wsmid:IdentifyResponse>
      <wsmid:ProtocolVersion>http://schemas.dmtf.org/wbem/wsman/1/wsman.xsd</wsmid:ProtocolVersion>
      <wsmid:ProductVendor>Microsoft Corporation</wsmid:ProductVendor>
      <wsmid:ProductVersion>OS: 10.0.20348 SP: 0.0 Stack: 3.0</wsmid:ProductVersion>
      <wsmid:SecurityProfiles>
        <wsmid:SecurityProfileName>HTTP_BASIC</wsmid:SecurityProfileName>
        <wsmid:SecurityProfileName>HTTP_NTLM</wsmid:SecurityProfileName>
        <wsmid:SecurityProfileName>HTTP_KERBEROS</wsmid:SecurityProfileName>
      </wsmid:SecurityProfiles>
    </wsmid:IdentifyResponse>
  </s:Body>
</s:Envelope>"""

class WinRMHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/plain")
        self.send_header("Server", "Microsoft-HTTPAPI/2.0")
        self.end_headers()
        self.wfile.write(b"Microsoft WinRM Service active (WS-Management 1.1 compliant)")

    def do_POST(self):
        content_length = int(self.headers.get('Content-Length', 0))
        body = self.rfile.read(content_length) if content_length > 0 else b""
        
        self.send_response(200)
        self.send_header("Content-Type", "application/soap+xml;charset=UTF-8")
        self.send_header("Server", "Microsoft-HTTPAPI/2.0")
        self.end_headers()
        self.wfile.write(IDENTIFY_RESPONSE.encode('utf-8'))

    def log_message(self, format, *args):
        # Quiet logger
        pass

def run(port=5985):
    server_address = ('0.0.0.0', port)
    httpd = HTTPServer(server_address, WinRMHandler)
    print(f"[*] Aegis Windows Server WinRM Listener listening on port {port}...")
    httpd.serve_forever()

if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 5985
    run(port)
