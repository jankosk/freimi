use core::fmt::Debug;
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

pub struct Telemetry {
    cycle: u32,
    start_ms: u64,
    reset: String,
    prev_cycle: u32,
    prev_stage: Stage,
    fields: Vec<(&'static str, String)>,
}

impl Telemetry {
    pub fn new(reset: ResetReason) -> Self {
        let prev_cycle = CYCLE.load(Ordering::Relaxed);
        let prev_stage = Stage::from_code(STAGE.load(Ordering::Relaxed));
        CYCLE.store(prev_cycle + 1, Ordering::Relaxed);
        STAGE.store(Stage::Boot.code(), Ordering::Relaxed);

        Self {
            cycle: prev_cycle + 1,
            start_ms: now_ms(),
            reset: format!("{reset:?}"),
            prev_cycle,
            prev_stage,
            fields: Vec::new(),
        }
    }

    pub fn elapsed_ms(&self) -> u64 {
        now_ms().saturating_sub(self.start_ms)
    }

    pub fn set(&mut self, key: &'static str, value: impl ToString) {
        let value = value.to_string();
        if let Some((_, existing)) = self.fields.iter_mut().find(|(k, _)| *k == key) {
            *existing = value;
        } else {
            self.fields.push((key, value));
        }
    }

    pub fn error(&mut self, step: &str, err: &dyn Debug) {
        self.set("error", format!("{step}: {err:?}"));
    }

    pub fn flush(&mut self, url: &str) {
        let mut line = format!(
            "cycle={} t={}ms reset={} prev_cycle={} prev_stage={}",
            self.cycle,
            self.elapsed_ms(),
            self.reset,
            self.prev_cycle,
            self.prev_stage.name()
        );
        for (key, value) in &self.fields {
            line.push_str(&format!(" {key}={value}"));
        }
        println!("[telemetry] {line}");
        if let Err(err) = post(url, line.as_bytes()) {
            eprintln!("Telemetry POST failed: {err:?}");
        }
    }
}

fn post(url: &str, body: &[u8]) -> anyhow::Result<()> {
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
    Ok(())
}
