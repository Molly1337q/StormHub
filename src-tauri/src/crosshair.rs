use std::collections::{HashMap, HashSet};
use std::hash::{Hash, Hasher};
use std::sync::atomic::{AtomicIsize, Ordering};
use std::sync::{mpsc, Mutex, OnceLock};
use std::thread;
use std::time::Instant;

use tauri::{AppHandle, Emitter};

use crate::edit_macro::{is_combo_match, parse_input_code, parse_input_combo, InputCode};

use windows::core::{w, GUID, PCWSTR};
use windows::Win32::Foundation::{COLORREF, HINSTANCE, HWND, LPARAM, LRESULT, POINT, SIZE, WPARAM};
use windows::Win32::Graphics::Gdi::{
  CreateCompatibleDC, CreateDIBSection, DeleteDC, DeleteObject, GetDC, ReleaseDC, SelectObject,
  AC_SRC_ALPHA, AC_SRC_OVER, BI_RGB, BITMAPINFO, BITMAPINFOHEADER, BLENDFUNCTION, DIB_RGB_COLORS,
  HBITMAP, HDC, HGDIOBJ,
};
use windows::Win32::Graphics::GdiPlus::{
  ColorAdjustTypeBitmap, ColorMatrix, ColorMatrixFlagsDefault, DashCapFlat, FillModeAlternate,
  GdipAddPathArc, GdipAddPathLine, GdipClosePathFigure, GdipCreateBitmapFromScan0,
  GdipCreateFromHDC, GdipCreateImageAttributes,
  GdipCreatePath, GdipCreatePen1, GdipCreateSolidFill, GdipDeleteBrush, GdipDeleteGraphics,
  GdipDeletePath, GdipDeletePen, GdipDisposeImage, GdipDisposeImageAttributes, GdipDrawEllipse,
  GdipDrawImageRectRect, GdipDrawLine, GdipDrawPath, GdipFillEllipse, GdipFillRectangle,
  GdipGetImageHeight, GdipGetImageWidth, GdipGetPropertyItem, GdipGetPropertyItemSize,
  GdipGraphicsClear, GdipImageGetFrameCount, GdipImageSelectActiveFrame, GdipLoadImageFromFile,
  GdipResetClip, GdipResetWorldTransform, GdipRotateWorldTransform, GdipSetClipPath,
  GdipSetImageAttributesColorMatrix,
  GdipSetInterpolationMode, GdipSetPenLineCap197819, GdipSetPenLineJoin, GdipSetPixelOffsetMode,
  GdipSetSmoothingMode, GdipTranslateWorldTransform, GdiplusStartup, GdiplusStartupInput,
  GpBitmap, GpBrush,
  GpGraphics, GpImage, GpImageAttributes, GpPath, GpPen, GpSolidFill,
  InterpolationModeBilinear, LineCapSquare, LineJoinMiter, MatrixOrderPrepend,
  PixelOffsetModeHalf, PropertyItem, SmoothingModeAntiAlias, UnitPixel,
};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::Accessibility::{SetWinEventHook, UnhookWinEvent, HWINEVENTHOOK};
use windows::Win32::UI::HiDpi::GetDpiForWindow;
use windows::Win32::UI::WindowsAndMessaging::{
  CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetMessageW, GetSystemMetrics,
  KillTimer, PostMessageW, RegisterClassW, SetTimer, SetWindowPos, ShowWindow, TranslateMessage,
  EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_MINIMIZEEND, EVENT_SYSTEM_SWITCHEND, HWND_TOPMOST, MSG,
  SM_CXSCREEN, SM_CYSCREEN, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW, SW_HIDE,
  SW_SHOWNOACTIVATE, ULW_ALPHA, UpdateLayeredWindow, WINEVENT_OUTOFCONTEXT,
  WINEVENT_SKIPOWNPROCESS, WM_APP, WM_DISPLAYCHANGE, WM_TIMER, WNDCLASSW, WS_EX_LAYERED,
  WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_EX_TRANSPARENT, WS_POPUP,
};

const WM_UPDATE_CROSSHAIR: u32 = WM_APP + 2;
const WM_SET_CENTER_GUIDE: u32 = WM_APP + 3;
const WM_PRELOAD_CACHE: u32 = WM_APP + 4;
const WM_RAISE_CROSSHAIR: u32 = WM_APP + 5;
const TIMER_ANIM: usize = 1;
const TIMER_REASSERT: usize = 2;
const FOREGROUND_COOLDOWN_MS: u64 = 400;
const WIN_SIZE: i32 = 400;
const GUIDE_SIZE: i32 = 260;
const PROPERTY_TAG_FRAME_DELAY: u32 = 0x5100;
const FRAME_DIMENSION_TIME: GUID = GUID::from_u128(0x6aedbd6d_3fb5_418a_83a6_7f45229dc872);
const PIXEL_FORMAT_32BPP_PARGB: i32 = 0x000E_200B;

#[derive(Clone, serde::Deserialize)]
pub struct CrosshairLayer {
  #[serde(default = "default_true")]
  pub visible: bool,
  #[serde(default = "default_kind")]
  pub kind: String,
  #[serde(default = "default_color")]
  pub color: String,
  #[serde(default = "default_size")]
  pub size: f32,
  #[serde(default = "default_thickness")]
  pub thickness: f32,
  #[serde(default = "default_gap")]
  pub gap: f32,
  #[serde(default = "default_opacity")]
  pub opacity: f32,
  #[serde(default)]
  pub rotation: f32,
  #[serde(default)]
  pub offset_x: f32,
  #[serde(default)]
  pub offset_y: f32,
  #[serde(default)]
  pub arms: Vec<String>,
  #[serde(default)]
  pub t_shape: bool,
  #[serde(default = "default_true")]
  pub outline: bool,
  #[serde(default = "default_outline_thickness")]
  pub outline_thickness: f32,
  #[serde(default = "default_outline_color")]
  pub outline_color: String,
  #[serde(default = "default_outline_opacity")]
  pub outline_opacity: f32,
  #[serde(default)]
  pub image_data: String,
  #[serde(default = "default_aspect")]
  pub image_aspect: String,
  #[serde(default)]
  pub image_radius: f32,
  #[serde(default)]
  pub frames: Vec<String>,
  #[serde(default = "default_frame_delay")]
  pub frame_delay_ms: u32,
  #[serde(default)]
  pub spin_enabled: bool,
  #[serde(default = "default_spin_dir")]
  pub spin_dir: String,
  #[serde(default = "default_spin_speed")]
  pub spin_speed: f32,
  #[serde(default = "default_spin_pivot")]
  pub spin_pivot: String,
}

#[derive(Clone, serde::Deserialize)]
pub struct CrosshairConfig {
  #[serde(default = "default_true")]
  pub enabled: bool,
  #[serde(default)]
  pub rotation: f32,
  #[serde(default)]
  pub offset_x: f32,
  #[serde(default)]
  pub offset_y: f32,
  #[serde(default)]
  pub spin_enabled: bool,
  #[serde(default = "default_spin_dir")]
  pub spin_dir: String,
  #[serde(default = "default_spin_speed")]
  pub spin_speed: f32,
  #[serde(default = "default_global_spin_pivot")]
  pub spin_pivot: String,
  #[serde(default)]
  pub layers: Vec<CrosshairLayer>,
}

fn default_true() -> bool {
  true
}
fn default_kind() -> String {
  "cross".to_string()
}
fn default_color() -> String {
  "#00ff88".to_string()
}
fn default_outline_color() -> String {
  "#000000".to_string()
}
fn default_outline_opacity() -> f32 {
  0.85
}
fn default_size() -> f32 {
  10.0
}
fn default_thickness() -> f32 {
  2.0
}
fn default_gap() -> f32 {
  4.0
}
fn default_opacity() -> f32 {
  1.0
}
fn default_outline_thickness() -> f32 {
  1.0
}
fn default_aspect() -> String {
  "original".to_string()
}
fn default_spin_dir() -> String {
  "cw".to_string()
}
fn default_spin_speed() -> f32 {
  90.0
}
fn default_spin_pivot() -> String {
  "self".to_string()
}
fn default_global_spin_pivot() -> String {
  "center".to_string()
}
fn default_frame_delay() -> u32 {
  33
}

impl Default for CrosshairConfig {
  fn default() -> Self {
    Self {
      enabled: true,
      rotation: 0.0,
      offset_x: 0.0,
      offset_y: 0.0,
      spin_enabled: false,
      spin_dir: default_spin_dir(),
      spin_speed: default_spin_speed(),
      spin_pivot: default_global_spin_pivot(),
      layers: Vec::new(),
    }
  }
}

fn default_hold_mode() -> String {
  "hide".to_string()
}

#[derive(Clone, serde::Deserialize)]
pub struct CrosshairSlotDto {
  #[serde(default = "default_true")]
  pub enabled: bool,
  #[serde(default = "default_true")]
  pub show_crosshair: bool,
  #[serde(default)]
  pub key: String,
  #[serde(default)]
  pub hold_enabled: bool,
  #[serde(default)]
  pub hold_key: String,
  #[serde(default = "default_hold_mode")]
  pub hold_mode: String,
  pub config: CrosshairConfig,
}

#[derive(Clone, serde::Deserialize)]
pub struct CrosshairStateDto {
  pub enabled: bool,
  #[serde(default)]
  pub slot_switch_enabled: bool,
  #[serde(default)]
  pub toggle_key: String,
  #[serde(default)]
  pub active_slot: usize,
  #[serde(default)]
  pub slots: Vec<CrosshairSlotDto>,
}

#[derive(Clone)]
struct CompiledSlot {
  enabled: bool,
  show_crosshair: bool,
  key_code: Option<InputCode>,
  hold_enabled: bool,
  hold_code: Option<InputCode>,
  hold_combo: Vec<InputCode>,
  hold_mode: String,
  config: CrosshairConfig,
}

#[derive(Clone, Default)]
struct RuntimeState {
  enabled: bool,
  slot_switch_enabled: bool,
  toggle_code: Option<InputCode>,
  toggle_combo: Vec<InputCode>,
  active_slot: usize,
  hold_active: bool,
  slots: Vec<CompiledSlot>,
}

fn slot_effective_visible(enabled: bool, slot: &CompiledSlot, hold_active: bool) -> bool {
  if !enabled || !slot.show_crosshair || !slot.config.enabled {
    return false;
  }
  let has_hold_bind = slot.hold_enabled && (slot.hold_code.is_some() || !slot.hold_combo.is_empty());
  if !has_hold_bind {
    return true;
  }
  if slot.hold_mode == "show" {
    hold_active
  } else {
    !hold_active
  }
}

#[derive(Clone, Copy, Eq, PartialEq, Hash)]
struct ImageKey {
  len: usize,
  hash: u64,
}

impl ImageKey {
  /// Fast O(1) fingerprint for data URLs (avoids hashing multi-MB base64 strings every frame).
  fn from_url(data_url: &str) -> Self {
    let bytes = data_url.as_bytes();
    let len = bytes.len();
    let mut h: u64 = 0xcbf29ce484222325;
    let feed = |h: &mut u64, slice: &[u8]| {
      for &b in slice {
        *h ^= b as u64;
        *h = h.wrapping_mul(0x100000001b3);
      }
    };
    if len <= 2048 {
      feed(&mut h, bytes);
    } else {
      const SAMPLES: usize = 64;
      const CHUNK: usize = 32;
      let step = (len - CHUNK) / (SAMPLES - 1);
      for i in 0..SAMPLES {
        let start = if i == SAMPLES - 1 { len - CHUNK } else { i * step };
        feed(&mut h, &bytes[start..start + CHUNK]);
      }
    }
    Self { len, hash: h }
  }
}

struct CachedImage {
  ptr: *mut GpImage,
  width: u32,
  height: u32,
  frame_count: u32,
  frame_delays_ms: Vec<u32>,
  total_duration_ms: u32,
  apng_frames: Vec<*mut GpImage>,
  _apng_buffers: Vec<Vec<u8>>,
  active_frame_idx: u32,
}

struct ImageCache {
  map: HashMap<ImageKey, CachedImage>,
  counter: u64,
}

impl ImageCache {
  fn new() -> Self {
    Self {
      map: HashMap::new(),
      counter: 0,
    }
  }

  fn frame_index_for(&self, data_url: &str, elapsed_ms: u64) -> Option<u32> {
    let key = ImageKey::from_url(data_url);
    let entry = self.map.get(&key)?;
    if entry.frame_count <= 1 {
      return Some(0);
    }
    let mut t = (elapsed_ms % entry.total_duration_ms as u64) as u32;
    for (i, &delay) in entry.frame_delays_ms.iter().enumerate() {
      if t < delay {
        return Some(i as u32);
      }
      t -= delay;
    }
    Some(0)
  }

  unsafe fn get_or_load(&mut self, data_url: &str) -> Option<(*mut GpImage, u32, u32, u32)> {
    if data_url.is_empty() {
      return None;
    }
    let key = ImageKey::from_url(data_url);
    if let Some(entry) = self.map.get(&key) {
      return Some((entry.ptr, entry.width, entry.height, entry.frame_count));
    }
    if self.map.len() >= 512 {
      unsafe { self.clear() };
    }
    let (ext, bytes) = decode_data_url_with_ext(data_url)?;
    self.counter += 1;

    // Fast path for APNG: decode directly into in-memory premultiplied BGRA bitmaps (no disk I/O / re-encoding!)
    if ext == "png" && bytes.windows(4).any(|w| w == b"acTL") {
      if let Some(cached) = unsafe { decode_apng_in_memory(&bytes) } {
        let res = (cached.ptr, cached.width, cached.height, cached.frame_count);
        self.map.insert(key, cached);
        return Some(res);
      }
    }

    let path = std::env::temp_dir().join(format!("fmacro_xhair_{}.{}", self.counter, ext));
    if std::fs::write(&path, &bytes).is_err() {
      return None;
    }
    let mut wide: Vec<u16> = path.to_string_lossy().encode_utf16().collect();
    wide.push(0);

    let mut img: *mut GpImage = std::ptr::null_mut();
    let status = unsafe { GdipLoadImageFromFile(PCWSTR(wide.as_ptr()), &mut img) };
    if status == windows::Win32::Graphics::GdiPlus::Ok && !img.is_null() {
      let mut w: u32 = 0;
      let mut h: u32 = 0;
      let mut frame_count: u32 = 1;
      unsafe {
        GdipGetImageWidth(img, &mut w);
        GdipGetImageHeight(img, &mut h);
        let _ = GdipImageGetFrameCount(img, &FRAME_DIMENSION_TIME, &mut frame_count);
      }
      let frame_count = frame_count.max(1);
      let mut frame_delays_ms = vec![100u32; frame_count as usize];
      if frame_count > 1 {
        let mut prop_size: u32 = 0;
        let ok = unsafe {
          GdipGetPropertyItemSize(img, PROPERTY_TAG_FRAME_DELAY, &mut prop_size)
            == windows::Win32::Graphics::GdiPlus::Ok
            && prop_size >= std::mem::size_of::<PropertyItem>() as u32
        };
        if ok {
          let mut buf = vec![0u8; prop_size as usize];
          let status2 = unsafe {
            GdipGetPropertyItem(
              img,
              PROPERTY_TAG_FRAME_DELAY,
              prop_size,
              buf.as_mut_ptr() as *mut PropertyItem,
            )
          };
          if status2 == windows::Win32::Graphics::GdiPlus::Ok {
            let item = unsafe { &*(buf.as_ptr() as *const PropertyItem) };
            let n = (item.length as usize / 4).min(frame_count as usize);
            if !item.value.is_null() {
              let vals = unsafe { std::slice::from_raw_parts(item.value as *const u32, n) };
              for (i, &cs) in vals.iter().enumerate() {
                frame_delays_ms[i] = (cs * 10).max(16);
              }
            }
          }
        }
      }
      let total_duration_ms: u32 = frame_delays_ms.iter().sum::<u32>().max(16);

      self.map.insert(
        key,
        CachedImage {
          ptr: img,
          width: w,
          height: h,
          frame_count,
          frame_delays_ms,
          total_duration_ms,
          apng_frames: Vec::new(),
          _apng_buffers: Vec::new(),
          active_frame_idx: 0,
        },
      );
      Some((img, w, h, frame_count))
    } else {
      None
    }
  }

  unsafe fn select_gif_frame(&mut self, data_url: &str, elapsed_ms: u64) -> Option<*mut GpImage> {
    let key = ImageKey::from_url(data_url);
    let entry = self.map.get_mut(&key)?;
    if entry.frame_count <= 1 {
      return Some(entry.ptr);
    }
    let mut t = (elapsed_ms % entry.total_duration_ms as u64) as u32;
    let mut idx = 0u32;
    for (i, &delay) in entry.frame_delays_ms.iter().enumerate() {
      if t < delay {
        idx = i as u32;
        break;
      }
      t -= delay;
    }
    if entry.active_frame_idx == idx {
      return Some(entry.ptr);
    }
    entry.active_frame_idx = idx;
    if !entry.apng_frames.is_empty() {
      if let Some(&fptr) = entry.apng_frames.get(idx as usize) {
        entry.ptr = fptr;
      }
      return Some(entry.ptr);
    }
    unsafe {
      let _ = GdipImageSelectActiveFrame(entry.ptr, &FRAME_DIMENSION_TIME, idx);
    }
    Some(entry.ptr)
  }

  unsafe fn clear(&mut self) {
    for (_, entry) in self.map.drain() {
      if entry.apng_frames.is_empty() {
        if !entry.ptr.is_null() {
          unsafe { GdipDisposeImage(entry.ptr); }
        }
      } else {
        for fptr in entry.apng_frames {
          if !fptr.is_null() {
            unsafe { GdipDisposeImage(fptr); }
          }
        }
      }
    }
  }
}

unsafe fn decode_apng_in_memory(bytes: &[u8]) -> Option<CachedImage> {
  let mut decoder = png::Decoder::new(std::io::Cursor::new(bytes));
  decoder.set_transformations(png::Transformations::EXPAND | png::Transformations::STRIP_16);
  let mut reader = decoder.read_info().ok()?;
  let info = reader.info();
  let canvas_w = info.width;
  let canvas_h = info.height;
  let num_frames = info
    .animation_control()
    .map(|ac| ac.num_frames as usize)
    .unwrap_or(0);
  if num_frames <= 1 || canvas_w == 0 || canvas_h == 0 {
    return None;
  }

  let stride = (canvas_w * 4) as i32;
  let mut canvas = vec![0u8; (canvas_w * canvas_h * 4) as usize];
  let mut buf = vec![0u8; reader.output_buffer_size()];
  let mut delays = Vec::with_capacity(num_frames);
  let mut apng_frames: Vec<*mut GpImage> = Vec::with_capacity(num_frames);
  let mut apng_buffers: Vec<Vec<u8>> = Vec::with_capacity(num_frames);

  for _fi in 0..num_frames {
    let Ok(out_info) = reader.next_frame(&mut buf) else {
      break;
    };
    let fc = reader.info().frame_control().cloned();
    let delay_ms = fc
      .as_ref()
      .map(|c| {
        let den = if c.delay_den == 0 { 100 } else { c.delay_den as u32 };
        ((c.delay_num as u32) * 1000 / den).max(16)
      })
      .unwrap_or(100);
    let (fx, fy, fw, fh) = match fc.as_ref() {
      Some(c) => (c.x_offset, c.y_offset, c.width, c.height),
      None => (0, 0, out_info.width, out_info.height),
    };
    let is_over = matches!(fc.as_ref().map(|c| c.blend_op), Some(png::BlendOp::Over));
    let prev_canvas = if matches!(fc.as_ref().map(|c| c.dispose_op), Some(png::DisposeOp::Previous)) {
      Some(canvas.clone())
    } else {
      None
    };

    let bpp = match out_info.color_type {
      png::ColorType::Rgba => 4usize,
      png::ColorType::Rgb => 3usize,
      _ => 4usize,
    };
    for row in 0..fh {
      let dy = fy + row;
      if dy >= canvas_h { continue; }
      for col in 0..fw {
        let dx = fx + col;
        if dx >= canvas_w { continue; }
        let si = ((row * fw + col) as usize) * bpp;
        let di = ((dy * canvas_w + dx) as usize) * 4;
        if si + bpp > out_info.buffer_size() || di + 4 > canvas.len() { continue; }
        let sr = buf[si];
        let sg = if bpp >= 3 { buf[si + 1] } else { sr };
        let sb = if bpp >= 3 { buf[si + 2] } else { sr };
        let sa = if bpp == 4 { buf[si + 3] } else { 255 };
        if is_over && sa < 255 {
          let sa_u = sa as u32;
          let inv = 255 - sa_u;
          canvas[di] = ((sr as u32 * sa_u + canvas[di] as u32 * inv + 127) / 255) as u8;
          canvas[di + 1] = ((sg as u32 * sa_u + canvas[di + 1] as u32 * inv + 127) / 255) as u8;
          canvas[di + 2] = ((sb as u32 * sa_u + canvas[di + 2] as u32 * inv + 127) / 255) as u8;
          canvas[di + 3] = (sa_u + (canvas[di + 3] as u32 * inv + 127) / 255).min(255) as u8;
        } else {
          canvas[di] = sr;
          canvas[di + 1] = sg;
          canvas[di + 2] = sb;
          canvas[di + 3] = sa;
        }
      }
    }

    // Convert RGBA -> premultiplied BGRA (native PixelFormat32bppPARGB for blazing-fast GDI+ blitting)
    let mut pargb = vec![0u8; canvas.len()];
    for i in (0..canvas.len()).step_by(4) {
      let r = canvas[i] as u32;
      let g = canvas[i + 1] as u32;
      let b = canvas[i + 2] as u32;
      let a = canvas[i + 3] as u32;
      pargb[i] = ((b * a + 127) / 255) as u8;
      pargb[i + 1] = ((g * a + 127) / 255) as u8;
      pargb[i + 2] = ((r * a + 127) / 255) as u8;
      pargb[i + 3] = a as u8;
    }

    let mut bmp: *mut GpBitmap = std::ptr::null_mut();
    let st = unsafe {
      GdipCreateBitmapFromScan0(
        canvas_w as i32,
        canvas_h as i32,
        stride,
        PIXEL_FORMAT_32BPP_PARGB,
        Some(pargb.as_ptr()),
        &mut bmp,
      )
    };
    if st == windows::Win32::Graphics::GdiPlus::Ok && !bmp.is_null() {
      apng_frames.push(bmp as *mut GpImage);
      apng_buffers.push(pargb);
      delays.push(delay_ms);
    }

    if let Some(prev) = prev_canvas {
      canvas = prev;
    } else if matches!(fc.as_ref().map(|c| c.dispose_op), Some(png::DisposeOp::Background)) {
      for row in 0..fh {
        let dy = fy + row;
        if dy >= canvas_h { continue; }
        for col in 0..fw {
          let dx = fx + col;
          if dx >= canvas_w { continue; }
          let di = ((dy * canvas_w + dx) as usize) * 4;
          if di + 4 <= canvas.len() {
            canvas[di] = 0;
            canvas[di + 1] = 0;
            canvas[di + 2] = 0;
            canvas[di + 3] = 0;
          }
        }
      }
    }
  }

  if apng_frames.len() <= 1 {
    for fptr in apng_frames {
      if !fptr.is_null() {
        unsafe { GdipDisposeImage(fptr); }
      }
    }
    return None;
  }

  let frame_count = apng_frames.len() as u32;
  let total_duration_ms = delays.iter().sum::<u32>().max(16);
  let ptr = apng_frames[0];
  Some(CachedImage {
    ptr,
    width: canvas_w,
    height: canvas_h,
    frame_count,
    frame_delays_ms: delays,
    total_duration_ms,
    apng_frames,
    _apng_buffers: apng_buffers,
    active_frame_idx: 0,
  })
}

fn layer_has_animation(layer: &CrosshairLayer, img_cache: &ImageCache) -> bool {
  if !layer.visible || layer.kind != "image" {
    return false;
  }
  if layer.frames.len() > 1 {
    return true;
  }
  if !layer.image_data.is_empty() {
    let key = ImageKey::from_url(&layer.image_data);
    if let Some(entry) = img_cache.map.get(&key) {
      if entry.frame_count > 1 {
        return true;
      }
    }
  }
  false
}

fn config_has_spin(cfg: &CrosshairConfig) -> bool {
  if cfg.spin_enabled && cfg.spin_speed.is_finite() && cfg.spin_speed.abs() > 0.0 {
    return true;
  }
  cfg.layers.iter().any(|l| {
    l.visible && l.spin_enabled && l.spin_speed.is_finite() && l.spin_speed.abs() > 0.0
  })
}

fn animation_frame_signature(cfg: &CrosshairConfig, img_cache: &ImageCache, elapsed_ms: u64) -> u64 {
  let mut hasher = std::collections::hash_map::DefaultHasher::new();
  for (i, layer) in cfg.layers.iter().enumerate() {
    if !layer.visible || layer.kind != "image" {
      continue;
    }
    if layer.frames.len() > 1 {
      let delay = layer.frame_delay_ms.max(16) as u64;
      let idx = ((elapsed_ms / delay) as usize) % layer.frames.len();
      i.hash(&mut hasher);
      idx.hash(&mut hasher);
    } else if !layer.image_data.is_empty() {
      if let Some(idx) = img_cache.frame_index_for(&layer.image_data, elapsed_ms) {
        i.hash(&mut hasher);
        idx.hash(&mut hasher);
      }
    }
  }
  hasher.finish()
}

struct RenderSurface {
  screen_dc: HDC,
  mem_dc: HDC,
  dib: HBITMAP,
  old_bmp: HGDIOBJ,
  graphics: *mut GpGraphics,
  size_px: i32,
  last_x: i32,
  last_y: i32,
  last_win_px: i32,
  is_visible: bool,
}

impl RenderSurface {
  fn new() -> Self {
    Self {
      screen_dc: HDC::default(),
      mem_dc: HDC::default(),
      dib: HBITMAP::default(),
      old_bmp: HGDIOBJ::default(),
      graphics: std::ptr::null_mut(),
      size_px: 0,
      last_x: i32::MIN,
      last_y: i32::MIN,
      last_win_px: 0,
      is_visible: false,
    }
  }

  unsafe fn ensure_size(&mut self, win_px: i32) -> bool {
    if self.size_px == win_px && !self.graphics.is_null() {
      return true;
    }
    unsafe { self.release_buffers() };
    let screen_dc = unsafe { GetDC(None) };
    let mem_dc = unsafe { CreateCompatibleDC(Some(screen_dc)) };
    let bmi = BITMAPINFO {
      bmiHeader: BITMAPINFOHEADER {
        biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
        biWidth: win_px,
        biHeight: -win_px,
        biPlanes: 1,
        biBitCount: 32,
        biCompression: BI_RGB.0,
        ..Default::default()
      },
      ..Default::default()
    };
    let mut bits: *mut std::ffi::c_void = std::ptr::null_mut();
    let Ok(dib) = (unsafe {
      CreateDIBSection(Some(screen_dc), &bmi, DIB_RGB_COLORS, &mut bits, None, 0)
    }) else {
      unsafe {
        let _ = DeleteDC(mem_dc);
        ReleaseDC(None, screen_dc);
      }
      return false;
    };
    let old_bmp = unsafe { SelectObject(mem_dc, dib.into()) };
    let mut graphics: *mut GpGraphics = std::ptr::null_mut();
    unsafe {
      GdipCreateFromHDC(mem_dc, &mut graphics);
      GdipSetSmoothingMode(graphics, SmoothingModeAntiAlias);
      GdipSetPixelOffsetMode(graphics, PixelOffsetModeHalf);
      GdipSetInterpolationMode(graphics, InterpolationModeBilinear);
    }
    self.screen_dc = screen_dc;
    self.mem_dc = mem_dc;
    self.dib = dib;
    self.old_bmp = old_bmp;
    self.graphics = graphics;
    self.size_px = win_px;
    true
  }

  unsafe fn release_buffers(&mut self) {
    unsafe {
      if !self.graphics.is_null() {
        GdipDeleteGraphics(self.graphics);
        self.graphics = std::ptr::null_mut();
      }
      if !self.mem_dc.0.is_null() {
        if !self.old_bmp.0.is_null() {
          SelectObject(self.mem_dc, self.old_bmp);
          self.old_bmp = HGDIOBJ::default();
        }
        if !self.dib.0.is_null() {
          let _ = DeleteObject(self.dib.into());
          self.dib = HBITMAP::default();
        }
        let _ = DeleteDC(self.mem_dc);
        self.mem_dc = HDC::default();
      }
      if !self.screen_dc.0.is_null() {
        ReleaseDC(None, self.screen_dc);
        self.screen_dc = HDC::default();
      }
    }
    self.size_px = 0;
  }
}

impl Drop for RenderSurface {
  fn drop(&mut self) {
    unsafe { self.release_buffers() };
  }
}

fn config_needs_timer(visible: bool, cfg: &CrosshairConfig, img_cache: &ImageCache) -> bool {
  if !visible {
    return false;
  }
  if cfg.spin_enabled && cfg.spin_speed.abs() > 0.0 {
    return true;
  }
  for layer in &cfg.layers {
    if layer.visible && layer.spin_enabled && layer.spin_speed.abs() > 0.0 {
      return true;
    }
  }
  cfg.layers.iter().any(|l| layer_has_animation(l, img_cache))
}

static STATE: OnceLock<Mutex<RuntimeState>> = OnceLock::new();
static APP_HANDLE: OnceLock<AppHandle> = OnceLock::new();
static CROSSHAIR_TX: OnceLock<mpsc::Sender<(bool, CrosshairConfig)>> = OnceLock::new();
static CROSSHAIR_HWND: AtomicIsize = AtomicIsize::new(0);
static CENTER_GUIDE_VISIBLE: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
static PRELOAD_QUEUE: OnceLock<Mutex<Vec<String>>> = OnceLock::new();

fn preload_queue() -> &'static Mutex<Vec<String>> {
  PRELOAD_QUEUE.get_or_init(|| Mutex::new(Vec::new()))
}

fn state_lock() -> &'static Mutex<RuntimeState> {
  STATE.get_or_init(|| Mutex::new(RuntimeState::default()))
}

static LAST_FG_RAISE: OnceLock<Mutex<Option<Instant>>> = OnceLock::new();

unsafe extern "system" fn foreground_event_hook(
  _hook: HWINEVENTHOOK,
  event: u32,
  target_hwnd: HWND,
  _id_object: i32,
  _id_child: i32,
  _thread_id: u32,
  _event_time: u32,
) {
  if (event != EVENT_SYSTEM_FOREGROUND
    && event != EVENT_SYSTEM_SWITCHEND
    && event != EVENT_SYSTEM_MINIMIZEEND)
    || !is_enabled()
  {
    return;
  }
  let raw_xhair = CROSSHAIR_HWND.load(Ordering::Relaxed);
  if raw_xhair == 0 || target_hwnd.0 as isize == raw_xhair {
    return;
  }
  let lock = LAST_FG_RAISE.get_or_init(|| Mutex::new(None));
  if let Ok(mut guard) = lock.lock() {
    let now = Instant::now();
    if let Some(prev) = *guard {
      if now.duration_since(prev).as_millis() < FOREGROUND_COOLDOWN_MS as u128 {
        return;
      }
    }
    *guard = Some(now);
  }
  unsafe {
    let _ = PostMessageW(
      Some(HWND(raw_xhair as *mut _)),
      WM_RAISE_CROSSHAIR,
      WPARAM(0),
      LPARAM(0),
    );
  }
}

unsafe fn create_crosshair_window(hinstance: HINSTANCE, class_name: PCWSTR) -> HWND {
  unsafe {
    CreateWindowExW(
      WS_EX_LAYERED | WS_EX_TOPMOST | WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE,
      class_name,
      w!("StormHub Crosshair"),
      WS_POPUP,
      0,
      0,
      WIN_SIZE,
      WIN_SIZE,
      None,
      None,
      Some(hinstance),
      None,
    )
    .unwrap_or_default()
  }
}

pub fn init(app: Option<AppHandle>) {
  if let Some(a) = app {
    let _ = APP_HANDLE.set(a);
  }
  if CROSSHAIR_TX.get().is_some() {
    return;
  }
  let (tx, rx) = mpsc::channel::<(bool, CrosshairConfig)>();
  let _ = CROSSHAIR_TX.set(tx);

  thread::spawn(move || unsafe {
    let mut gdip_token: usize = 0;
    let gdip_input = GdiplusStartupInput {
      GdiplusVersion: 1,
      ..Default::default()
    };
    let _ = GdiplusStartup(&mut gdip_token, &gdip_input, std::ptr::null_mut());

    let hinstance: HINSTANCE = GetModuleHandleW(None).unwrap_or_default().into();
    let class_name = w!("StormHubCrosshairOverlay");
    let wc = WNDCLASSW {
      lpfnWndProc: Some(wnd_proc),
      hInstance: hinstance,
      lpszClassName: class_name,
      ..Default::default()
    };
    RegisterClassW(&wc);

    let mut hwnd = create_crosshair_window(hinstance, class_name);
    CROSSHAIR_HWND.store(hwnd.0 as isize, Ordering::SeqCst);

    let guide_class_name = w!("StormHubCenterGuideOverlay");
    let guide_wc = WNDCLASSW {
      lpfnWndProc: Some(wnd_proc),
      hInstance: hinstance,
      lpszClassName: guide_class_name,
      ..Default::default()
    };
    RegisterClassW(&guide_wc);
    let guide_hwnd = CreateWindowExW(
      WS_EX_LAYERED | WS_EX_TOPMOST | WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE,
      guide_class_name,
      w!("StormHub Center Guide"),
      WS_POPUP,
      0,
      0,
      GUIDE_SIZE,
      GUIDE_SIZE,
      None,
      None,
      Some(hinstance),
      None,
    )
    .unwrap_or_default();

    let mut latest = (false, CrosshairConfig::default());
    let mut img_cache = ImageCache::new();
    let mut surface = RenderSurface::new();
    let mut spin_angle: f32 = 0.0;
    let anim_start = Instant::now();
    let mut last_tick = Instant::now();
    let mut timer_active = false;
    let mut last_frame_sig: u64 = u64::MAX;

    let sync_timer = |need: bool, active: &mut bool, tick: &mut Instant, target: HWND| {
      if need != *active {
        *active = need;
        if *active {
          *tick = Instant::now();
          SetTimer(Some(target), TIMER_ANIM, 16, None);
        } else {
          let _ = KillTimer(Some(target), TIMER_ANIM);
        }
      }
    };

    let mut has_cmd = false;
    while let Ok(cmd) = rx.try_recv() {
      latest = cmd;
      has_cmd = true;
    }
    if has_cmd {
      apply_render(hwnd, latest.0, &latest.1, &mut img_cache, &mut surface, spin_angle, 0);
      last_frame_sig = animation_frame_signature(&latest.1, &img_cache, 0);
      let need = config_needs_timer(latest.0, &latest.1, &img_cache);
      sync_timer(need, &mut timer_active, &mut last_tick, hwnd);
    }
    if CENTER_GUIDE_VISIBLE.load(std::sync::atomic::Ordering::Relaxed) {
      apply_center_guide(guide_hwnd, hwnd, true);
    }

    let fg_hook = SetWinEventHook(
      EVENT_SYSTEM_FOREGROUND,
      EVENT_SYSTEM_MINIMIZEEND,
      None,
      Some(foreground_event_hook),
      0,
      0,
      WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS,
    );
    let mut reassert_step: u8 = 0;

    let mut msg = MSG::default();
    while GetMessageW(&mut msg, None, 0, 0).as_bool() {
      if msg.message == WM_UPDATE_CROSSHAIR {
        let mut updated = false;
        while let Ok(cmd) = rx.try_recv() {
          latest = cmd;
          updated = true;
        }
        if updated {
          if !latest.1.spin_enabled {
            spin_angle = 0.0;
          }
          let elapsed = anim_start.elapsed().as_millis() as u64;
          apply_render(hwnd, latest.0, &latest.1, &mut img_cache, &mut surface, spin_angle, elapsed);
          last_frame_sig = animation_frame_signature(&latest.1, &img_cache, elapsed);
          let need = config_needs_timer(latest.0, &latest.1, &img_cache);
          sync_timer(need, &mut timer_active, &mut last_tick, hwnd);
        }
      } else if msg.message == WM_SET_CENTER_GUIDE {
        let show = CENTER_GUIDE_VISIBLE.load(std::sync::atomic::Ordering::Relaxed);
        apply_center_guide(guide_hwnd, hwnd, show);
      } else if msg.message == WM_PRELOAD_CACHE {
        let urls = if let Ok(mut q) = preload_queue().lock() {
          std::mem::take(&mut *q)
        } else {
          Vec::new()
        };
        for url in urls {
          if !url.is_empty() {
            let key = ImageKey::from_url(&url);
            if !img_cache.map.contains_key(&key) {
              let _ = img_cache.get_or_load(&url);
            }
          }
        }
        let need = config_needs_timer(latest.0, &latest.1, &img_cache);
        sync_timer(need, &mut timer_active, &mut last_tick, hwnd);
      } else if msg.message == WM_RAISE_CROSSHAIR {
        if latest.0 {
          // One-shot stepped reasserts (250ms, 900ms, 1800ms) for borderless/FSO/DX12 focus changes.
          reassert_step = 1;
          SetTimer(Some(hwnd), TIMER_REASSERT, 250, None);
        }
      } else if msg.message == WM_TIMER && msg.wParam.0 == TIMER_REASSERT {
        let _ = KillTimer(Some(hwnd), TIMER_REASSERT);
        if latest.0 {
          let elapsed = anim_start.elapsed().as_millis() as u64;
          let _ = KillTimer(Some(hwnd), TIMER_ANIM);
          timer_active = false;
          let _ = ShowWindow(hwnd, SW_HIDE);
          let _ = DestroyWindow(hwnd);

          hwnd = create_crosshair_window(hinstance, class_name);
          CROSSHAIR_HWND.store(hwnd.0 as isize, Ordering::SeqCst);
          surface.is_visible = false;
          surface.last_win_px = 0;

          apply_render(hwnd, true, &latest.1, &mut img_cache, &mut surface, spin_angle, elapsed);
          last_frame_sig = animation_frame_signature(&latest.1, &img_cache, elapsed);
          let _ = SetWindowPos(
            hwnd,
            Some(HWND_TOPMOST),
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW,
          );
          let need = config_needs_timer(latest.0, &latest.1, &img_cache);
          sync_timer(need, &mut timer_active, &mut last_tick, hwnd);

          // Schedule next one-shot step if needed (no continuous loop).
          if reassert_step == 1 {
            reassert_step = 2;
            SetTimer(Some(hwnd), TIMER_REASSERT, 650, None);
          } else if reassert_step == 2 {
            reassert_step = 3;
            SetTimer(Some(hwnd), TIMER_REASSERT, 900, None);
          } else {
            reassert_step = 0;
          }
        } else {
          reassert_step = 0;
        }
      } else if msg.message == WM_TIMER && msg.wParam.0 == TIMER_ANIM {
        if config_needs_timer(latest.0, &latest.1, &img_cache) {
          let now = Instant::now();
          let dt = (now - last_tick).as_secs_f32().min(0.1);
          last_tick = now;
          let has_spin = config_has_spin(&latest.1);
          if latest.1.spin_enabled && latest.1.spin_speed.abs() > 0.0 {
            let dir = if latest.1.spin_dir == "ccw" { -1.0 } else { 1.0 };
            spin_angle = (spin_angle + dir * latest.1.spin_speed * dt) % 360.0;
          }
          let elapsed = anim_start.elapsed().as_millis() as u64;
          let sig = animation_frame_signature(&latest.1, &img_cache, elapsed);
          if has_spin || sig != last_frame_sig {
            last_frame_sig = sig;
            apply_render(hwnd, true, &latest.1, &mut img_cache, &mut surface, spin_angle, elapsed);
          }
        } else {
          sync_timer(false, &mut timer_active, &mut last_tick, hwnd);
        }
      } else {
        let _ = TranslateMessage(&msg);
        DispatchMessageW(&msg);
      }
    }
    if !fg_hook.is_invalid() {
      let _ = UnhookWinEvent(fg_hook);
    }
    img_cache.clear();
  });
}

fn push_render(visible: bool, cfg: CrosshairConfig) {
  init(None);
  if let Some(tx) = CROSSHAIR_TX.get() {
    let _ = tx.send((visible, cfg));
  }
  let raw = CROSSHAIR_HWND.load(Ordering::Relaxed);
  if raw != 0 {
    unsafe {
      let _ = PostMessageW(
        Some(HWND(raw as *mut _)),
        WM_UPDATE_CROSSHAIR,
        WPARAM(0),
        LPARAM(0),
      );
    }
  }
}

pub fn set_center_guide(show: bool) {
  CENTER_GUIDE_VISIBLE.store(show, std::sync::atomic::Ordering::Relaxed);
  init(None);
  let raw = CROSSHAIR_HWND.load(Ordering::Relaxed);
  if raw != 0 {
    unsafe {
      let _ = PostMessageW(
        Some(HWND(raw as *mut _)),
        WM_SET_CENTER_GUIDE,
        WPARAM(if show { 1 } else { 0 }),
        LPARAM(0),
      );
    }
  }
}

unsafe fn apply_center_guide(guide_hwnd: HWND, crosshair_hwnd: HWND, visible: bool) {
  if !visible {
    unsafe {
      let _ = ShowWindow(guide_hwnd, SW_HIDE);
    }
    return;
  }

  let dpi = (unsafe { GetDpiForWindow(guide_hwnd) } as f32).max(96.0);
  let scale = dpi / 96.0;
  let win_px = (GUIDE_SIZE as f32 * scale).round() as i32;
  let screen_w = unsafe { GetSystemMetrics(SM_CXSCREEN) };
  let screen_h = unsafe { GetSystemMetrics(SM_CYSCREEN) };
  let x = (screen_w - win_px) / 2;
  let y = (screen_h - win_px) / 2;

  unsafe {
    let _ = SetWindowPos(
      guide_hwnd,
      Some(HWND_TOPMOST),
      x,
      y,
      win_px,
      win_px,
      SWP_NOACTIVATE,
    );
    render_center_guide(guide_hwnd, scale, win_px);
    let _ = ShowWindow(guide_hwnd, SW_SHOWNOACTIVATE);
    // Keep the user's crosshair stacked above the alignment guide
    let _ = SetWindowPos(
      crosshair_hwnd,
      Some(HWND_TOPMOST),
      0,
      0,
      0,
      0,
      SWP_NOACTIVATE
        | windows::Win32::UI::WindowsAndMessaging::SWP_NOMOVE
        | windows::Win32::UI::WindowsAndMessaging::SWP_NOSIZE,
    );
  }
}

unsafe fn render_center_guide(hwnd: HWND, scale: f32, win_px: i32) {
  let screen_dc = unsafe { GetDC(None) };
  let mem_dc = unsafe { CreateCompatibleDC(Some(screen_dc)) };
  let bmi = BITMAPINFO {
    bmiHeader: BITMAPINFOHEADER {
      biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
      biWidth: win_px,
      biHeight: -win_px,
      biPlanes: 1,
      biBitCount: 32,
      biCompression: BI_RGB.0,
      ..Default::default()
    },
    ..Default::default()
  };

  let mut bits: *mut std::ffi::c_void = std::ptr::null_mut();
  let Ok(dib) = (unsafe {
    CreateDIBSection(Some(screen_dc), &bmi, DIB_RGB_COLORS, &mut bits, None, 0)
  }) else {
    unsafe {
      let _ = DeleteDC(mem_dc);
      ReleaseDC(None, screen_dc);
    }
    return;
  };
  let old_bmp = unsafe { SelectObject(mem_dc, dib.into()) };

  let mut graphics: *mut GpGraphics = std::ptr::null_mut();
  unsafe {
    GdipCreateFromHDC(mem_dc, &mut graphics);
    GdipSetSmoothingMode(graphics, SmoothingModeAntiAlias);
    GdipSetPixelOffsetMode(graphics, PixelOffsetModeHalf);
    GdipGraphicsClear(graphics, 0);

    let cx = win_px as f32 / 2.0;
    let cy = win_px as f32 / 2.0;
    let r = 12.0 * scale;
    let inner = 5.0 * scale;
    let arm = 24.0 * scale;

    let mut halo_pen: *mut GpPen = std::ptr::null_mut();
    GdipCreatePen1(0xBB00_0000, 3.0 * scale, UnitPixel, &mut halo_pen);
    let mut main_pen: *mut GpPen = std::ptr::null_mut();
    // High-contrast neon magenta (#FF2E88) that stands out on dark, light, sky, and grass backgrounds
    GdipCreatePen1(0xFFFF_2E88, 1.3 * scale, UnitPixel, &mut main_pen);

    for pen in [halo_pen, main_pen] {
      // Outer circle
      GdipDrawEllipse(graphics, pen, cx - r, cy - r, r * 2.0, r * 2.0);
      // Side lines extending outside the circle
      GdipDrawLine(graphics, pen, cx - arm, cy, cx - r, cy);
      GdipDrawLine(graphics, pen, cx + r, cy, cx + arm, cy);
      GdipDrawLine(graphics, pen, cx, cy - arm, cx, cy - r);
      GdipDrawLine(graphics, pen, cx, cy + r, cx, cy + arm);
      // Small crosshair inside the circle
      GdipDrawLine(graphics, pen, cx - inner, cy, cx + inner, cy);
      GdipDrawLine(graphics, pen, cx, cy - inner, cx, cy + inner);
    }

    GdipDeletePen(main_pen);
    GdipDeletePen(halo_pen);

    GdipDeleteGraphics(graphics);
  }

  let pt_src = POINT { x: 0, y: 0 };
  let size = SIZE {
    cx: win_px,
    cy: win_px,
  };
  let blend = BLENDFUNCTION {
    BlendOp: AC_SRC_OVER as u8,
    BlendFlags: 0,
    SourceConstantAlpha: 255,
    AlphaFormat: AC_SRC_ALPHA as u8,
  };
  unsafe {
    let _ = UpdateLayeredWindow(
      hwnd,
      None,
      None,
      Some(&size),
      Some(mem_dc),
      Some(&pt_src),
      COLORREF(0),
      Some(&blend),
      ULW_ALPHA,
    );
    SelectObject(mem_dc, old_bmp);
    let _ = DeleteObject(dib.into());
    let _ = DeleteDC(mem_dc);
    ReleaseDC(None, screen_dc);
  }
}

pub fn update_state(dto: CrosshairStateDto) {
  let compiled: Vec<CompiledSlot> = dto
    .slots
    .into_iter()
    .map(|s| {
      let hold_trimmed = s.hold_key.trim();
      let hold_code = if hold_trimmed.is_empty() {
        None
      } else {
        parse_input_code(hold_trimmed)
      };
      let hold_combo = if hold_trimmed.is_empty() {
        Vec::new()
      } else {
        parse_input_combo(hold_trimmed)
      };
      let hold_mode = if s.hold_mode == "show" {
        "show".to_string()
      } else {
        "hide".to_string()
      };
      CompiledSlot {
        enabled: s.enabled,
        show_crosshair: s.show_crosshair,
        key_code: if s.key.trim().is_empty() {
          None
        } else {
          parse_input_code(&s.key)
        },
        hold_enabled: s.hold_enabled,
        hold_code,
        hold_combo,
        hold_mode,
        config: s.config,
      }
    })
    .collect();

  let active = if compiled.is_empty() {
    0
  } else {
    dto.active_slot.min(compiled.len() - 1)
  };

  let mut preload_urls: Vec<String> = Vec::new();
  let (visible, render_cfg) = if let Ok(mut guard) = state_lock().lock() {
    let slot_changed = guard.active_slot != active || !dto.enabled;
    guard.enabled = dto.enabled;
    guard.slot_switch_enabled = dto.slot_switch_enabled;
    guard.toggle_code = if dto.toggle_key.trim().is_empty() {
      None
    } else {
      parse_input_code(&dto.toggle_key)
    };
    guard.toggle_combo = if dto.toggle_key.trim().is_empty() {
      Vec::new()
    } else {
      parse_input_combo(&dto.toggle_key)
    };
    guard.active_slot = active;
    if slot_changed {
      guard.hold_active = false;
    }
    guard.slots = compiled;

    let mut seen_keys: HashSet<ImageKey> = HashSet::new();
    for slot in &guard.slots {
      for layer in &slot.config.layers {
        if !layer.image_data.is_empty() {
          let k = ImageKey::from_url(&layer.image_data);
          if seen_keys.insert(k) {
            preload_urls.push(layer.image_data.clone());
          }
        }
        for frame in &layer.frames {
          if !frame.is_empty() {
            let k = ImageKey::from_url(frame);
            if seen_keys.insert(k) {
              preload_urls.push(frame.clone());
            }
          }
        }
      }
    }

    if let Some(slot) = guard.slots.get(guard.active_slot) {
      let vis = slot_effective_visible(guard.enabled, slot, guard.hold_active);
      (vis, slot.config.clone())
    } else {
      (false, CrosshairConfig::default())
    }
  } else {
    (false, CrosshairConfig::default())
  };

  push_render(visible, render_cfg);
  crate::discord_rpc::refresh();

  if !preload_urls.is_empty() {
    if let Ok(mut q) = preload_queue().lock() {
      q.extend(preload_urls);
    }
    let raw = CROSSHAIR_HWND.load(Ordering::Relaxed);
    if raw != 0 {
      unsafe {
        let _ = PostMessageW(
          Some(HWND(raw as *mut _)),
          WM_PRELOAD_CACHE,
          WPARAM(0),
          LPARAM(0),
        );
      }
    }
  }
}

pub fn is_enabled() -> bool {
  state_lock().lock().map(|g| g.enabled).unwrap_or(false)
}

/// Non-blocking input handler invoked from the low-level input hooks.
pub fn handle_input_event(code: InputCode, is_down: bool) {
  let mut toggled_to: Option<bool> = None;
  let mut matched_slot: Option<(usize, bool, CrosshairConfig)> = None;
  let mut emit_slot_changed = false;

  if let Ok(mut guard) = state_lock().lock() {
    if is_down {
      let is_toggle = if !guard.toggle_combo.is_empty() {
        is_combo_match(&guard.toggle_combo, code)
      } else {
        guard.toggle_code == Some(code)
      };
      if is_toggle {
        guard.enabled = !guard.enabled;
        guard.hold_active = false;
        toggled_to = Some(guard.enabled);
        crate::discord_rpc::refresh();
        if let Some(slot) = guard.slots.get(guard.active_slot) {
          let vis = slot_effective_visible(guard.enabled, slot, guard.hold_active);
          matched_slot = Some((guard.active_slot, vis, slot.config.clone()));
        }
      } else if guard.enabled && guard.slot_switch_enabled {
        if let Some(idx) = guard
          .slots
          .iter()
          .position(|s| s.enabled && s.key_code == Some(code))
        {
          guard.active_slot = idx;
          guard.hold_active = false;
          emit_slot_changed = true;
          let slot = &guard.slots[idx];
          let vis = slot_effective_visible(guard.enabled, slot, guard.hold_active);
          matched_slot = Some((idx, vis, slot.config.clone()));
        }
      }
    }

    if matched_slot.is_none() && guard.enabled {
      let idx = guard.active_slot;
      let enabled = guard.enabled;
      let should_toggle_hold = guard.slots.get(idx).map(|slot| {
        if !slot.hold_enabled {
          return false;
        }
        let is_hold_match = if is_down {
          if !slot.hold_combo.is_empty() {
            is_combo_match(&slot.hold_combo, code)
          } else {
            slot.hold_code == Some(code)
          }
        } else {
          slot.hold_code == Some(code) || slot.hold_combo.contains(&code)
        };
        is_hold_match && guard.hold_active != is_down
      }).unwrap_or(false);
      if should_toggle_hold {
        guard.hold_active = is_down;
        if let Some(slot) = guard.slots.get(idx) {
          let vis = slot_effective_visible(enabled, slot, is_down);
          matched_slot = Some((idx, vis, slot.config.clone()));
        }
      }
    }
  }

  if let Some((idx, vis, cfg)) = matched_slot {
    push_render(vis, cfg);
    if let Some(app) = APP_HANDLE.get() {
      if let Some(enabled) = toggled_to {
        let _ = app.emit("crosshair-toggled", enabled);
      } else if emit_slot_changed {
        let _ = app.emit("crosshair-slot-changed", idx);
      }
    }
  }
}

unsafe fn apply_render(
  hwnd: HWND,
  visible: bool,
  cfg: &CrosshairConfig,
  img_cache: &mut ImageCache,
  surface: &mut RenderSurface,
  spin_angle: f32,
  elapsed_ms: u64,
) {
  if !visible {
    if surface.is_visible {
      surface.is_visible = false;
      unsafe {
        let _ = ShowWindow(hwnd, SW_HIDE);
      }
    }
    return;
  }

  let dpi = (unsafe { GetDpiForWindow(hwnd) } as f32).max(96.0);
  let scale = dpi / 96.0;
  let win_px = (WIN_SIZE as f32 * scale).round() as i32;
  let screen_w = unsafe { GetSystemMetrics(SM_CXSCREEN) };
  let screen_h = unsafe { GetSystemMetrics(SM_CYSCREEN) };
  let x = (screen_w - win_px) / 2;
  let y = (screen_h - win_px) / 2;

  unsafe {
    if !surface.is_visible
      || surface.last_x != x
      || surface.last_y != y
      || surface.last_win_px != win_px
    {
      surface.last_x = x;
      surface.last_y = y;
      surface.last_win_px = win_px;
      let _ = SetWindowPos(
        hwnd,
        Some(HWND_TOPMOST),
        x,
        y,
        win_px,
        win_px,
        SWP_NOACTIVATE,
      );
    }
    render_crosshair(hwnd, cfg, img_cache, surface, spin_angle, elapsed_ms, scale, win_px);
    if !surface.is_visible {
      surface.is_visible = true;
      let _ = ShowWindow(hwnd, SW_SHOWNOACTIVATE);
    }
  }
}

unsafe fn render_crosshair(
  hwnd: HWND,
  cfg: &CrosshairConfig,
  img_cache: &mut ImageCache,
  surface: &mut RenderSurface,
  spin_angle: f32,
  elapsed_ms: u64,
  scale: f32,
  win_px: i32,
) {
  if !unsafe { surface.ensure_size(win_px) } {
    return;
  }
  let graphics = surface.graphics;
  let mem_dc = surface.mem_dc;

  unsafe {
    GdipGraphicsClear(graphics, 0);

    let cx = win_px as f32 / 2.0;
    let cy = win_px as f32 / 2.0;
    let active_spin = if cfg.spin_enabled && cfg.spin_speed.is_finite() && cfg.spin_speed.abs() > 0.0 {
      spin_angle
    } else {
      0.0
    };
    let global_angle = (if cfg.rotation.is_finite() { cfg.rotation } else { 0.0 }) + active_spin;

    for layer in &cfg.layers {
      if !layer.visible {
        continue;
      }
      GdipResetWorldTransform(graphics);
      let lcx = cx + (cfg.offset_x + layer.offset_x) * scale;
      let lcy = cy + (cfg.offset_y + layer.offset_y) * scale;
      let layer_spin = if !cfg.spin_enabled
        && layer.spin_enabled
        && layer.spin_speed.is_finite()
        && layer.spin_speed.abs() > 0.0
      {
        let dir = if layer.spin_dir == "ccw" { -1.0 } else { 1.0 };
        (dir * layer.spin_speed * (elapsed_ms as f32 / 1000.0)) % 360.0
      } else {
        0.0
      };
      let layer_rot = (if layer.rotation.is_finite() { layer.rotation } else { 0.0 }) + layer_spin;
      let (lpx, lpy) = if layer.spin_pivot == "center" { (cx, cy) } else { (lcx, lcy) };
      let (gpx, gpy) = if cfg.spin_pivot == "self" { (lcx, lcy) } else { (cx, cy) };
      if global_angle.abs() > 0.001 {
        GdipTranslateWorldTransform(graphics, gpx, gpy, MatrixOrderPrepend);
        GdipRotateWorldTransform(graphics, global_angle, MatrixOrderPrepend);
        GdipTranslateWorldTransform(graphics, -gpx, -gpy, MatrixOrderPrepend);
      }
      if layer_rot.abs() > 0.001 {
        GdipTranslateWorldTransform(graphics, lpx, lpy, MatrixOrderPrepend);
        GdipRotateWorldTransform(graphics, layer_rot, MatrixOrderPrepend);
        GdipTranslateWorldTransform(graphics, -lpx, -lpy, MatrixOrderPrepend);
      }

      draw_layer(graphics, lcx, lcy, layer, img_cache, elapsed_ms, scale);

      GdipResetWorldTransform(graphics);
    }
  }

  let pt_src = POINT { x: 0, y: 0 };
  let size = SIZE {
    cx: win_px,
    cy: win_px,
  };
  let blend = BLENDFUNCTION {
    BlendOp: AC_SRC_OVER as u8,
    BlendFlags: 0,
    SourceConstantAlpha: 255,
    AlphaFormat: AC_SRC_ALPHA as u8,
  };
  unsafe {
    let _ = UpdateLayeredWindow(
      hwnd,
      None,
      None,
      Some(&size),
      Some(mem_dc),
      Some(&pt_src),
      COLORREF(0),
      Some(&blend),
      ULW_ALPHA,
    );
  }
}

unsafe fn draw_layer(
  graphics: *mut GpGraphics,
  cx: f32,
  cy: f32,
  layer: &CrosshairLayer,
  img_cache: &mut ImageCache,
  elapsed_ms: u64,
  scale: f32,
) {
  let size = (layer.size * scale).max(0.5);
  let thick = (layer.thickness * scale).max(0.5);
  let gap = layer.gap * scale;
  let opacity = layer.opacity.clamp(0.0, 1.0);
  let alpha = ((opacity * 255.0).round() as u32).min(255);
  let fg_rgb = parse_hex_rgb(&layer.color);
  let fg_col = (alpha << 24) | fg_rgb;

  let ol_rgb = parse_hex_rgb_fallback(&layer.outline_color, 0x0000_00);
  let ol_alpha = ((layer.outline_opacity.clamp(0.0, 1.0) * 255.0).round() as u32).min(255);
  let ol_col = (ol_alpha << 24) | ol_rgb;
  let ol = if layer.outline {
    layer.outline_thickness.max(0.0) * scale
  } else {
    0.0
  };

  unsafe {
    let draw_rect = |x: f32, y: f32, w: f32, h: f32| {
      if layer.outline && ol > 0.0 {
        let mut brush: *mut GpSolidFill = std::ptr::null_mut();
        GdipCreateSolidFill(ol_col, &mut brush);
        GdipFillRectangle(
          graphics,
          brush as *mut GpBrush,
          x - ol,
          y - ol,
          w + ol * 2.0,
          h + ol * 2.0,
        );
        GdipDeleteBrush(brush as *mut GpBrush);
      }
      let mut brush: *mut GpSolidFill = std::ptr::null_mut();
      GdipCreateSolidFill(fg_col, &mut brush);
      GdipFillRectangle(graphics, brush as *mut GpBrush, x, y, w, h);
      GdipDeleteBrush(brush as *mut GpBrush);
    };

    let draw_polyline_path = |pts: &[(f32, f32)], closed: bool| {
      if pts.len() < 2 {
        return;
      }
      let mut path: *mut GpPath = std::ptr::null_mut();
      GdipCreatePath(FillModeAlternate, &mut path);
      for i in 0..pts.len() - 1 {
        GdipAddPathLine(path, pts[i].0, pts[i].1, pts[i + 1].0, pts[i + 1].1);
      }
      if closed {
        GdipClosePathFigure(path);
      }
      if layer.outline && ol > 0.0 {
        let mut pen: *mut GpPen = std::ptr::null_mut();
        GdipCreatePen1(ol_col, thick + ol * 2.0, UnitPixel, &mut pen);
        GdipSetPenLineJoin(pen, LineJoinMiter);
        if !closed {
          GdipSetPenLineCap197819(pen, LineCapSquare, LineCapSquare, DashCapFlat);
        }
        GdipDrawPath(graphics, pen, path);
        GdipDeletePen(pen);
      }
      let mut pen: *mut GpPen = std::ptr::null_mut();
      GdipCreatePen1(fg_col, thick, UnitPixel, &mut pen);
      GdipSetPenLineJoin(pen, LineJoinMiter);
      if !closed {
        GdipSetPenLineCap197819(pen, LineCapSquare, LineCapSquare, DashCapFlat);
      }
      GdipDrawPath(graphics, pen, path);
      GdipDeletePen(pen);
      GdipDeletePath(path);
    };

    match layer.kind.as_str() {
      "image" => {
        let active_url = if layer.frames.len() > 1 {
          let delay = layer.frame_delay_ms.max(16) as u64;
          let idx = ((elapsed_ms / delay) as usize) % layer.frames.len();
          &layer.frames[idx]
        } else {
          &layer.image_data
        };

        if let Some((mut ptr, iw_u, ih_u, fc)) = img_cache.get_or_load(active_url) {
          if fc > 1 {
            if let Some(selected) = img_cache.select_gif_frame(active_url, elapsed_ms) {
              ptr = selected;
            }
          }
          if iw_u > 0 && ih_u > 0 {
            let max_d = (size * 3.2).max(4.0);
            let (draw_w, draw_h) = if layer.image_aspect == "square" {
              (max_d, max_d)
            } else {
              let iw = iw_u as f32;
              let ih = ih_u as f32;
              let ratio = (max_d / iw).min(max_d / ih);
              (iw * ratio, ih * ratio)
            };
            let dx = cx - draw_w / 2.0;
            let dy = cy - draw_h / 2.0;
            let pct = layer.image_radius.clamp(0.0, 50.0);
            let mut clip_path: *mut GpPath = std::ptr::null_mut();
            if pct > 0.0 {
              let rad = (draw_w.min(draw_h) * pct / 100.0).max(0.5);
              let d2 = (rad * 2.0).min(draw_w).min(draw_h);
              GdipCreatePath(FillModeAlternate, &mut clip_path);
              GdipAddPathArc(clip_path, dx, dy, d2, d2, 180.0, 90.0);
              GdipAddPathArc(clip_path, dx + draw_w - d2, dy, d2, d2, 270.0, 90.0);
              GdipAddPathArc(clip_path, dx + draw_w - d2, dy + draw_h - d2, d2, d2, 0.0, 90.0);
              GdipAddPathArc(clip_path, dx, dy + draw_h - d2, d2, d2, 90.0, 90.0);
              GdipClosePathFigure(clip_path);
              GdipSetClipPath(graphics, clip_path, windows::Win32::Graphics::GdiPlus::CombineModeReplace);
            }
            if opacity < 0.999 {
              let mut attrs: *mut GpImageAttributes = std::ptr::null_mut();
              GdipCreateImageAttributes(&mut attrs);
              let cm = ColorMatrix {
                m: [
                  1.0, 0.0, 0.0, 0.0, 0.0,
                  0.0, 1.0, 0.0, 0.0, 0.0,
                  0.0, 0.0, 1.0, 0.0, 0.0,
                  0.0, 0.0, 0.0, opacity, 0.0,
                  0.0, 0.0, 0.0, 0.0, 1.0,
                ],
              };
              GdipSetImageAttributesColorMatrix(
                attrs,
                ColorAdjustTypeBitmap,
                true,
                &cm,
                std::ptr::null(),
                ColorMatrixFlagsDefault,
              );
              GdipDrawImageRectRect(
                graphics,
                ptr,
                dx,
                dy,
                draw_w,
                draw_h,
                0.0,
                0.0,
                iw_u as f32,
                ih_u as f32,
                UnitPixel,
                attrs,
                0,
                std::ptr::null_mut(),
              );
              GdipDisposeImageAttributes(attrs);
            } else {
              GdipDrawImageRectRect(
                graphics,
                ptr,
                dx,
                dy,
                draw_w,
                draw_h,
                0.0,
                0.0,
                iw_u as f32,
                ih_u as f32,
                UnitPixel,
                std::ptr::null_mut(),
                0,
                std::ptr::null_mut(),
              );
            }
            if !clip_path.is_null() {
              GdipResetClip(graphics);
              GdipDeletePath(clip_path);
            }
          }
        }
      }
      "dot" => {
        let d = size.max(1.0);
        let x = cx - d / 2.0;
        let y = cy - d / 2.0;
        if layer.outline && ol > 0.0 {
          let mut brush: *mut GpSolidFill = std::ptr::null_mut();
          GdipCreateSolidFill(ol_col, &mut brush);
          GdipFillEllipse(
            graphics,
            brush as *mut GpBrush,
            x - ol,
            y - ol,
            d + ol * 2.0,
            d + ol * 2.0,
          );
          GdipDeleteBrush(brush as *mut GpBrush);
        }
        let mut brush: *mut GpSolidFill = std::ptr::null_mut();
        GdipCreateSolidFill(fg_col, &mut brush);
        GdipFillEllipse(graphics, brush as *mut GpBrush, x, y, d, d);
        GdipDeleteBrush(brush as *mut GpBrush);
      }
      "circle" => {
        let r = size.max(1.0);
        let d = r * 2.0;
        let x = cx - r;
        let y = cy - r;
        if layer.outline && ol > 0.0 {
          let mut pen: *mut GpPen = std::ptr::null_mut();
          GdipCreatePen1(ol_col, thick + ol * 2.0, UnitPixel, &mut pen);
          GdipDrawEllipse(graphics, pen, x, y, d, d);
          GdipDeletePen(pen);
        }
        let mut pen: *mut GpPen = std::ptr::null_mut();
        GdipCreatePen1(fg_col, thick, UnitPixel, &mut pen);
        GdipDrawEllipse(graphics, pen, x, y, d, d);
        GdipDeletePen(pen);
      }
      "x_cross" => {
        let d1 = gap;
        let d2 = gap + size;
        let c = 0.7071_f32;
        let segs = [
          (cx + d1 * c, cy + d1 * c, cx + d2 * c, cy + d2 * c),
          (cx - d1 * c, cy + d1 * c, cx - d2 * c, cy + d2 * c),
          (cx + d1 * c, cy - d1 * c, cx + d2 * c, cy - d2 * c),
          (cx - d1 * c, cy - d1 * c, cx - d2 * c, cy - d2 * c),
        ];
        if layer.outline && ol > 0.0 {
          let mut pen: *mut GpPen = std::ptr::null_mut();
          GdipCreatePen1(ol_col, thick + ol * 2.0, UnitPixel, &mut pen);
          for (x1, y1, x2, y2) in segs {
            GdipDrawLine(graphics, pen, x1, y1, x2, y2);
          }
          GdipDeletePen(pen);
        }
        let mut pen: *mut GpPen = std::ptr::null_mut();
        GdipCreatePen1(fg_col, thick, UnitPixel, &mut pen);
        for (x1, y1, x2, y2) in segs {
          GdipDrawLine(graphics, pen, x1, y1, x2, y2);
        }
        GdipDeletePen(pen);
      }
      "chevron" => {
        let apex_y = cy + gap;
        draw_polyline_path(
          &[
            (cx - size, apex_y + size),
            (cx, apex_y),
            (cx + size, apex_y + size),
          ],
          false,
        );
      }
      "diamond" => {
        let r = gap + size;
        draw_polyline_path(
          &[
            (cx, cy - r),
            (cx + r, cy),
            (cx, cy + r),
            (cx - r, cy),
          ],
          true,
        );
      }
      "brackets" => {
        let x_l = cx - gap - size * 0.4;
        let x_r = cx + gap + size * 0.4;
        let half_h = size;
        let tick = (size * 0.45).max(3.0 * scale);
        draw_polyline_path(
          &[
            (x_l + tick, cy - half_h),
            (x_l, cy - half_h),
            (x_l, cy + half_h),
            (x_l + tick, cy + half_h),
          ],
          false,
        );
        draw_polyline_path(
          &[
            (x_r - tick, cy - half_h),
            (x_r, cy - half_h),
            (x_r, cy + half_h),
            (x_r - tick, cy + half_h),
          ],
          false,
        );
      }
      _ => {
        // "cross" (supports per-arm `arms` filter and `t_shape`)
        let show = |name: &str| {
          if layer.arms.is_empty() {
            name != "top" || !layer.t_shape
          } else {
            layer.arms.iter().any(|a| a.eq_ignore_ascii_case(name))
          }
        };
        if show("bottom") {
          draw_rect(cx - thick / 2.0, cy + gap, thick, size);
        }
        if show("left") {
          draw_rect(cx - gap - size, cy - thick / 2.0, size, thick);
        }
        if show("right") {
          draw_rect(cx + gap, cy - thick / 2.0, size, thick);
        }
        if show("top") {
          draw_rect(cx - thick / 2.0, cy - gap - size, thick, size);
        }
      }
    }
  }
}

fn parse_hex_rgb(hex: &str) -> u32 {
  parse_hex_rgb_fallback(hex, 0x00FF_88)
}

fn parse_hex_rgb_fallback(hex: &str, fallback: u32) -> u32 {
  let clean = hex.trim().trim_start_matches('#');
  if clean.len() != 6 {
    return fallback;
  }
  u32::from_str_radix(clean, 16).unwrap_or(fallback)
}

pub fn decode_data_url_with_ext(data_url: &str) -> Option<(&'static str, Vec<u8>)> {
  let (header, b64) = data_url.split_once("base64,")?;
  let ext = if header.contains("image/gif") {
    "gif"
  } else if header.contains("image/jpeg") || header.contains("image/jpg") {
    "jpg"
  } else if header.contains("image/svg") {
    "svg"
  } else {
    "png"
  };
  let mut out = Vec::with_capacity(b64.len() * 3 / 4);
  let mut buf: u32 = 0;
  let mut bits: u8 = 0;
  for byte in b64.bytes() {
    let val = match byte {
      b'A'..=b'Z' => byte - b'A',
      b'a'..=b'z' => byte - b'a' + 26,
      b'0'..=b'9' => byte - b'0' + 52,
      b'+' => 62,
      b'/' => 63,
      b'=' | b'\r' | b'\n' | b' ' => continue,
      _ => return None,
    };
    buf = (buf << 6) | val as u32;
    bits += 6;
    if bits >= 8 {
      bits -= 8;
      out.push(((buf >> bits) & 0xFF) as u8);
    }
  }
  Some((ext, out))
}

pub fn encode_base64(bytes: &[u8]) -> String {
  const TABLE: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let mut out = String::with_capacity((bytes.len() + 2) / 3 * 4);
  let mut i = 0;
  while i < bytes.len() {
    let b0 = bytes[i] as u32;
    let b1 = if i + 1 < bytes.len() { bytes[i + 1] as u32 } else { 0 };
    let b2 = if i + 2 < bytes.len() { bytes[i + 2] as u32 } else { 0 };
    let n = (b0 << 16) | (b1 << 8) | b2;
    out.push(TABLE[((n >> 18) & 63) as usize] as char);
    out.push(TABLE[((n >> 12) & 63) as usize] as char);
    out.push(if i + 1 < bytes.len() { TABLE[((n >> 6) & 63) as usize] as char } else { '=' });
    out.push(if i + 2 < bytes.len() { TABLE[(n & 63) as usize] as char } else { '=' });
    i += 3;
  }
  out
}

unsafe extern "system" fn wnd_proc(
  hwnd: HWND,
  msg: u32,
  wparam: WPARAM,
  lparam: LPARAM,
) -> LRESULT {
  if msg == WM_DISPLAYCHANGE && is_enabled() {
    let raw_xhair = CROSSHAIR_HWND.load(Ordering::Relaxed);
    if raw_xhair != 0 && hwnd.0 as isize == raw_xhair {
      unsafe {
        let _ = PostMessageW(Some(hwnd), WM_RAISE_CROSSHAIR, WPARAM(0), LPARAM(0));
      }
    }
  }
  unsafe { DefWindowProcW(hwnd, msg, wparam, lparam) }
}
