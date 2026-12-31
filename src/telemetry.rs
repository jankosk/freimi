use core::sync::atomic::{AtomicU32, Ordering};

use embedded_svc::http::client::Client;
use esp_idf_hal::reset::ResetReason;
use esp_idf_svc::http::client::{Configuration as HttpConfiguration, EspHttpConnection};

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Stage {
    Boot,
    Battery,
    Wifi,
    Frame,
    Refresh,
    Done,
}

impl Stage {
    fn code(self) -> u32 {
        match self {
            Stage::Boot => 0,
            Stage::Battery => 1,
            Stage::Wifi => 2,
            Stage::Frame => 3,
            Stage::Refresh => 4,
            Stage::Done => 5,
        }
    }

    fn from_code(code: u32) -> Self {
        match code {
            1 => Stage::Battery,
            2 => Stage::Wifi,
            3 => Stage::Frame,
            4 => Stage::Refresh,
            5 => Stage::Done,
            _ => Stage::Boot,
        }
    }

    fn name(self) -> &'static str {
        match self {
            Stage::Boot => "boot",
            Stage::Battery => "battery",
            Stage::Wifi => "wifi",
            Stage::Frame => "frame",
            Stage::Refresh => "refresh",
            Stage::Done => "done",
        }
    }
}

// Survive deep sleep so the next wake can report where the previous one died.
#[link_section = ".rtc.data"]
static CYCLE: AtomicU32 = AtomicU32::new(0);
#[link_section = ".rtc.data"]
static STAGE: AtomicU32 = AtomicU32::new(0);

pub fn set_stage(stage: Stage) {
    STAGE.store(stage.code(), Ordering::Relaxed);
}

fn now_ms() -> u64 {
    unsafe { esp_idf_sys::esp_timer_get_time() as u64 / 1000 }
}

pub fn endpoint(server_url: &str) -> String {
    format!("{}/telemetry", server_url.trim_end_matches('/'))
}

pub struct Telemetry {
    cycle: u32,
    start_ms: u64,
    reset: String,
    pending: Vec<String>,
}

impl Telemetry {
    pub fn new(reset: ResetReason) -> Self {
        let prev_cycle = CYCLE.load(Ordering::Relaxed);
        let prev_stage = Stage::from_code(STAGE.load(Ordering::Relaxed));
        let cycle = prev_cycle + 1;
        CYCLE.store(cycle, Ordering::Relaxed);
        STAGE.store(Stage::Boot.code(), Ordering::Relaxed);

        let mut telemetry = Self {
            cycle,
            start_ms: now_ms(),
            reset: format!("{reset:?}"),
            pending: Vec::new(),
        };
        telemetry.record(
            "boot",
            &format!("reset={} prev_cycle={prev_cycle}", telemetry.reset),
        );
        if prev_cycle > 0 && prev_stage != Stage::Done {
            telemetry.record(
                "prev_unfinished",
                &format!("cycle={prev_cycle} stage={}", prev_stage.name()),
            );
        }
        telemetry
    }

    pub fn cycle(&self) -> u32 {
        self.cycle
    }

    pub fn reset_reason(&self) -> &str {
        &self.reset
    }

    pub fn elapsed_ms(&self) -> u64 {
        now_ms().saturating_sub(self.start_ms)
    }

    pub fn record(&mut self, event: &str, fields: &str) {
        let line = if fields.is_empty() {
            format!(
                "cycle={} t={}ms event={event}",
                self.cycle,
                self.elapsed_ms()
            )
        } else {
            format!(
                "cycle={} t={}ms event={event} {fields}",
                self.cycle,
                self.elapsed_ms()
            )
        };
        println!("[telemetry] {line}");
        self.pending.push(line);
    }

    pub fn flush(&mut self, url: &str) {
        if self.pending.is_empty() {
            return;
        }
        let lines = core::mem::take(&mut self.pending);
        let mut body = lines.join("\n");
        body.push('\n');
        match post(url, body.as_bytes()) {
            Ok(status) => self.record(
                "telemetry_tx",
                &format!("ok=1 status={status} lines={}", lines.len()),
            ),
            Err(err) => {
                eprintln!("Telemetry POST failed: {err:?}");
                self.record("telemetry_tx", &format!("ok=0 lines={}", lines.len()));
            }
        }
    }
}

fn post(url: &str, body: &[u8]) -> anyhow::Result<u16> {
    let config = HttpConfiguration {
        buffer_size: Some(2048),
        timeout: Some(core::time::Duration::from_secs(3)),
        ..Default::default()
    };
    let mut client = Client::wrap(EspHttpConnection::new(&config)?);
    let mut request = client.post(url, &[("Content-Type", "text/plain")])?;
    let mut written = 0;
    while written < body.len() {
        let n = request.write(&body[written..])?;
        if n == 0 {
            anyhow::bail!("telemetry write stalled at {written}/{}", body.len());
        }
        written += n;
    }
    let response = request.submit()?;
    let status = response.status();
    if !(200..300).contains(&status) {
        anyhow::bail!("telemetry POST status {status}");
    }
    Ok(status)
}
