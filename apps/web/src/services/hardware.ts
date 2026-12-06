import type { HardwareCapabilities, QualityProfile } from '@linguaflow/contracts';

interface NavigatorExtended extends Navigator {
  deviceMemory?: number;
  gpu?: {
    requestAdapter: () => Promise<{ name?: string; info?: { description?: string; vendor?: string } } | null>;
  };
}

function detectWasmSimd(): boolean {
  try {
    // Minimal valid WASM module containing a v128.const SIMD opcode
    return WebAssembly.validate(
      new Uint8Array([
        0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0,
        253, 15, 253, 98, 11,
      ]),
    );
  } catch {
    return false;
  }
}

export async function inspectHardwareCapabilities(): Promise<HardwareCapabilities> {
  const nav = navigator as NavigatorExtended;
  const warnings: string[] = [];
  const activeAccelerators: string[] = [];

  const wasmAvailable = typeof WebAssembly === 'object';
  const wasmSimdAvailable = wasmAvailable && detectWasmSimd();
  if (wasmAvailable) {
    activeAccelerators.push(wasmSimdAvailable ? 'WASM-SIMD' : 'WASM');
  }

  let webgpuAvailable = false;
  let webgpuAdapterName: string | undefined;

  if (nav.gpu && typeof nav.gpu.requestAdapter === 'function') {
    try {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter) {
        webgpuAvailable = true;
        webgpuAdapterName =
          adapter.info?.description || adapter.info?.vendor || adapter.name || 'WebGPU Adapter';
        activeAccelerators.unshift('WebGPU');
      } else {
        warnings.push('WebGPU API present, but no active GPU adapter was returned; falling back to WASM.');
      }
    } catch {
      warnings.push('WebGPU probe rejected by browser policy; falling back to WASM.');
    }
  }

  const sharedArrayBufferAvailable = typeof SharedArrayBuffer !== 'undefined' && crossOriginIsolated;
  if (!sharedArrayBufferAvailable) {
    warnings.push(
      'Cross-origin isolation (COOP/COEP) is inactive on static hosting; WASM runs single-threaded unless WebGPU is active.',
    );
  }

  let opfsAvailable = false;
  try {
    opfsAvailable = Boolean(navigator.storage && typeof navigator.storage.getDirectory === 'function');
  } catch {
    opfsAvailable = false;
  }

  const indexedDbAvailable = typeof indexedDB !== 'undefined';
  const mediaRecorderAvailable = typeof MediaRecorder !== 'undefined';
  const displayMediaAudioSupported = Boolean(
    navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function',
  );
  const speechSynthesisAvailable = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const cpuCores = navigator.hardwareConcurrency || 2;
  const estimatedRamGb = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null;

  let storageQuotaBytes: number | null = null;
  let storageUsedBytes: number | null = null;
  if (navigator.storage && typeof navigator.storage.estimate === 'function') {
    try {
      const est = await navigator.storage.estimate();
      storageQuotaBytes = est.quota ?? null;
      storageUsedBytes = est.usage ?? null;
    } catch {
      // Ignore storage estimate restriction
    }
  }

  let recommendedProfile: QualityProfile = 'BALANCED';
  if ((estimatedRamGb !== null && estimatedRamGb <= 3) || cpuCores <= 2) {
    recommendedProfile = 'FAST';
  } else if (webgpuAvailable && (estimatedRamGb === null || estimatedRamGb >= 8) && cpuCores >= 6) {
    recommendedProfile = 'MAX_QUALITY';
  }

  if (storageQuotaBytes !== null && storageUsedBytes !== null) {
    const freeBytes = storageQuotaBytes - storageUsedBytes;
    if (freeBytes < 400 * 1024 * 1024) {
      warnings.push('Low browser storage quota remaining (< 400 MB); large models may fail to persist offline.');
    }
  }

  return {
    platform: 'web',
    webgpuAvailable,
    webgpuAdapterName,
    wasmAvailable,
    wasmSimdAvailable,
    sharedArrayBufferAvailable,
    opfsAvailable,
    indexedDbAvailable,
    mediaRecorderAvailable,
    displayMediaAudioSupported,
    speechSynthesisAvailable,
    cpuCores,
    estimatedRamGb,
    storageQuotaBytes,
    storageUsedBytes,
    activeAccelerators,
    recommendedProfile,
    warnings,
    checkedAt: Date.now(),
  };
}
