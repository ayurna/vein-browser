use serde_json::{json, Value};
use std::io::{self, Read, Write};
use std::net::TcpStream;
use std::path::Path;
use std::time::{Duration, Instant};

pub struct RdpClient {
    stream: TcpStream,
}

impl RdpClient {
    pub fn connect_with_retry(port: u16, timeout: Duration) -> io::Result<Self> {
        let addr = format!("127.0.0.1:{}", port);
        let start = Instant::now();
        let mut last_err = io::Error::new(io::ErrorKind::TimedOut, "RDP server did not respond");

        while start.elapsed() < timeout {
            match TcpStream::connect(&addr) {
                Ok(mut stream) => {
                    let _ = stream.set_read_timeout(Some(Duration::from_secs(10)));
                    let _ = stream.set_write_timeout(Some(Duration::from_secs(10)));
                    match read_packet(&mut stream) {
                        Ok(greeting) => {
                            if greeting.contains("applicationType") || greeting.contains("\"from\":\"root\"") {
                                return Ok(Self { stream });
                            }
                        }
                        Err(e) => last_err = e,
                    }
                }
                Err(e) => last_err = e,
            }
            std::thread::sleep(Duration::from_millis(250));
        }

        Err(last_err)
    }

    pub fn send_request(&mut self, payload: Value) -> io::Result<Value> {
        let raw = payload.to_string();
        let framed = format!("{}:{}", raw.len(), raw);
        self.stream.write_all(framed.as_bytes())?;
        self.stream.flush()?;

        for _ in 0..8 {
            let reply = read_packet(&mut self.stream)?;
            let parsed: Value = serde_json::from_str(&reply)
                .map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e))?;
            if parsed.get("from").is_some() {
                return Ok(parsed);
            }
        }
        Err(io::Error::new(io::ErrorKind::UnexpectedEof, "No RDP response"))
    }

    pub fn install_temp_addon(&mut self, extension_dir: &Path) -> io::Result<String> {
        let root = self.send_request(json!({
            "to": "root",
            "type": "getRoot"
        }))?;
        let actor = root
            .get("addonsActor")
            .and_then(|v| v.as_str())
            .ok_or_else(|| io::Error::new(io::ErrorKind::NotFound, "Missing addonsActor"))?
            .to_string();

        let canonical = std::fs::canonicalize(extension_dir)?;
        let clean = canonical
            .to_string_lossy()
            .trim_start_matches(r"\\?\")
            .to_string();

        let res = self.send_request(json!({
            "to": actor,
            "type": "installTemporaryAddon",
            "addonPath": clean
        }))?;

        if let Some(err) = res.get("error") {
            return Err(io::Error::new(
                io::ErrorKind::Other,
                format!("RDP install error: {}", err),
            ));
        }

        let id = res
            .get("addon")
            .and_then(|a| a.get("id"))
            .and_then(|v| v.as_str())
            .unwrap_or("vein@local.browser")
            .to_string();
        Ok(id)
    }

    pub fn is_addon_present(&mut self, addon_id: &str) -> io::Result<bool> {
        let res = self.send_request(json!({
            "to": "root",
            "type": "listAddons"
        }))?;
        let found = res
            .get("addons")
            .and_then(|v| v.as_array())
            .map(|list| {
                list.iter().any(|item| {
                    let is_id = item.get("id").and_then(|x| x.as_str()) == Some(addon_id);
                    let active = item.get("isActive").and_then(|x| x.as_bool()).unwrap_or(true);
                    is_id && active
                })
            })
            .unwrap_or(false);
        Ok(found)
    }
}

fn read_packet(stream: &mut TcpStream) -> io::Result<String> {
    let mut len_buf = Vec::with_capacity(16);
    let mut byte = [0u8; 1];
    loop {
        stream.read_exact(&mut byte)?;
        if byte[0] == b':' {
            break;
        }
        if len_buf.len() > 12 {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "RDP frame length too long",
            ));
        }
        len_buf.push(byte[0]);
    }
    let len_str = std::str::from_utf8(&len_buf)
        .map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e))?;
    let len: usize = len_str
        .trim()
        .parse()
        .map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e))?;
    let mut data = vec![0u8; len];
    stream.read_exact(&mut data)?;
    String::from_utf8(data).map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e))
}
