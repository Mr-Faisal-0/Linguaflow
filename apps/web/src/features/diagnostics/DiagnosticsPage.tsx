import React, { useState } from 'react';
import { Activity, CheckCircle2, Cpu, Play, Shield, Terminal } from 'lucide-react';
import { protectGlossaryAndEntities, restoreGlossaryPlaceholders } from '@linguaflow/glossary-core';
import { MODEL_CATALOG } from '@linguaflow/model-registry';
import { parseSrt, serializeToSrt } from '@linguaflow/subtitle-core';
import { Badge, Button, Card, PageHeader } from '@/components/ui/Primitives';
import { formatBytes } from '@/components/ui/formatters';
import { getAvailableLocalTtsVoices } from '@/services/advancedFeatures';
import { chunkAndAnalyzeAudioVad } from '@/services/mediaProbe';
import { useAppStore } from '@/store/useAppStore';

interface BenchmarkResult {
  name: string;
  durationMs: string;
  detail: string;
}

export const DiagnosticsPage: React.FC = () => {
  const { hardware } = useAppStore();
  const [benchmarks, setBenchmarks] = useState<BenchmarkResult[]>([]);
  const [runningBench, setRunningBench] = useState(false);

  const ttsVoices = getAvailableLocalTtsVoices();

  const runSelfTest = async () => {
    setRunningBench(true);
    const results: BenchmarkResult[] = [];

    // 1. Subtitle parse + serialize benchmark
    const t0 = performance.now();
    const sampleSrt = Array.from({ length: 250 }, (_, i) => {
      const start = i * 2;
      return `${i + 1}\n00:00:${String(start % 60).padStart(2, '0')},000 --> 00:00:${String((start + 1) % 60).padStart(2, '0')},500\nLine ${i + 1} testing Unicode: हिन्दी 日本語 Deutsch العربية`;
    }).join('\n\n');
    const cues = parseSrt(sampleSrt);
    const out = serializeToSrt(cues, { mode: 'dual' });
    const t1 = performance.now();
    results.push({
      name: 'Subtitle Core (250-cue Unicode SRT Round-Trip)',
      durationMs: (t1 - t0).toFixed(2),
      detail: `${cues.length} cues parsed & serialized (${out.length} chars)`,
    });

    // 2. VAD + 16kHz PCM chunking benchmark (60 seconds of synthetic speech-band sine)
    const t2 = performance.now();
    const pcm = new Float32Array(16000 * 60);
    for (let i = 0; i < pcm.length; i++) {
      pcm[i] = i % 32000 < 20000 ? Math.sin((2 * Math.PI * 240 * i) / 16000) * 0.25 : 0;
    }
    const chunks = chunkAndAnalyzeAudioVad(pcm, 16000, 20, 2, true);
    const t3 = performance.now();
    results.push({
      name: 'VAD & Audio Chunking (60s @ 16 kHz Mono)',
      durationMs: (t3 - t2).toFixed(2),
      detail: `${chunks.filter((c) => c.hasSpeech).length}/${chunks.length} speech chunks detected`,
    });

    // 3. Glossary placeholder protection benchmark
    const t4 = performance.now();
    const prot = protectGlossaryAndEntities(
      'Meet Dr. Kurosawa in München.',
      [
        {
          id: '1',
          sourceTerm: 'Kurosawa',
          targetTerm: 'Kurosawa',
          sourceLang: '*',
          targetLang: '*',
          caseSensitive: true,
          isProperNoun: true,
          createdAt: 0,
          updatedAt: 0,
        },
      ],
      'de',
      'en',
    );
    const rest = restoreGlossaryPlaceholders(`Treffen Sie Dr. ${prot.placeholders[0]?.token ?? ''} in Munich.`, prot);
    const t5 = performance.now();
    results.push({
      name: 'Glossary Entity Masking & Restoration',
      durationMs: (t5 - t4).toFixed(2),
      detail: `Restored "${rest.text}"`,
    });

    // 4. WebCrypto SHA-256 throughput check (4 MB buffer)
    const t6 = performance.now();
    const hashBuf = new Uint8Array(4 * 1024 * 1024);
    await crypto.subtle.digest('SHA-256', hashBuf);
    const t7 = performance.now();
    results.push({
      name: 'WebCrypto SHA-256 Model Integrity Check (4 MB)',
      durationMs: (t7 - t6).toFixed(2),
      detail: `${(4 / ((t7 - t6) / 1000)).toFixed(0)} MB/s hashing speed`,
    });

    setBenchmarks(results);
    setRunningBench(false);
  };

  return (
    <div>
      <PageHeader
        title="Diagnostics & About"
        subtitle="Inspect verified browser runtime capabilities, open-source model licenses, and run local benchmarks."
        actions={
          <Button variant="primary" disabled={runningBench} onClick={() => void runSelfTest()}>
            <Play className="h-4 w-4" />
            {runningBench ? 'Running Self-Test…' : 'Run Local Engine Benchmark'}
          </Button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
        <Card className="lg:col-span-6 space-y-3">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-[var(--accent)]" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Verified Hardware & Runtime Probe
            </h2>
          </div>

          {hardware && (
            <div className="divide-y divide-[var(--border-subtle)] text-xs">
              <div className="py-2 flex justify-between">
                <span className="text-[var(--text-secondary)]">WebGPU Acceleration</span>
                <Badge variant={hardware.webgpuAvailable ? 'success' : 'neutral'}>
                  {hardware.webgpuAvailable
                    ? `Active (${hardware.webgpuAdapterName ?? 'GPU'})`
                    : 'Unavailable (WASM fallback)'}
                </Badge>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-[var(--text-secondary)]">WebAssembly & SIMD</span>
                <Badge variant={hardware.wasmSimdAvailable ? 'success' : 'warning'}>
                  {hardware.wasmSimdAvailable ? 'WASM + SIMD Verified' : 'WASM Baseline'}
                </Badge>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-[var(--text-secondary)]">SharedArrayBuffer (COOP/COEP)</span>
                <Badge variant={hardware.sharedArrayBufferAvailable ? 'success' : 'neutral'}>
                  {hardware.sharedArrayBufferAvailable ? 'Multi-thread WASM' : 'Single-thread WASM'}
                </Badge>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-[var(--text-secondary)]">OPFS + IndexedDB Storage</span>
                <Badge variant="success">
                  {hardware.opfsAvailable ? 'OPFS + IndexedDB' : 'IndexedDB'}
                </Badge>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-[var(--text-secondary)]">Storage Quota / Used</span>
                <span className="font-mono-code">
                  {hardware.storageUsedBytes != null ? formatBytes(hardware.storageUsedBytes) : '-'} /{' '}
                  {hardware.storageQuotaBytes != null ? formatBytes(hardware.storageQuotaBytes) : '-'}
                </span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-[var(--text-secondary)]">CPU Concurrency / Est. RAM</span>
                <span className="font-mono-code">
                  {hardware.cpuCores} threads ·{' '}
                  {hardware.estimatedRamGb != null ? `${hardware.estimatedRamGb} GB` : 'Undisclosed'}
                </span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-[var(--text-secondary)]">System SpeechSynthesis Voices</span>
                <span className="font-mono-code">{ttsVoices.length} local voices</span>
              </div>
            </div>
          )}

          {hardware?.warnings && hardware.warnings.length > 0 && (
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3 text-[11px] text-[var(--text-secondary)] space-y-1">
              {hardware.warnings.map((w, i) => (
                <div key={i}>• {w}</div>
              ))}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-6 space-y-3">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[var(--success)]" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Local Self-Test Benchmarks
            </h2>
          </div>

          {benchmarks.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">
              Click “Run Local Engine Benchmark” to measure real SRT round-trip parsing, VAD chunking, glossary protection, and SHA-256 verification speed on your browser hardware.
            </p>
          ) : (
            <div className="space-y-2.5">
              {benchmarks.map((b) => (
                <div
                  key={b.name}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-medium text-[var(--text-primary)] flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success)]" />
                      {b.name}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">{b.detail}</div>
                  </div>
                  <Badge variant="accent" className="font-mono-code shrink-0">
                    {b.durationMs} ms
                  </Badge>
                </div>
              ))}
            </div>
          )}

          <div className="pt-3 border-t border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] space-y-1">
            <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
              <Terminal className="h-3.5 w-3.5" />
              LINGUAFLOW v1.0.0
            </div>
            <p>
              Tagline: <em>Your Media. Your Language. Your Device.</em> Open-source local AI media translation studio built with React, TypeScript, Web Workers, ONNX Runtime Web, and native Kotlin/Jetpack Compose Android.
            </p>
          </div>
        </Card>
      </div>

      {/* Model License Inventory */}
      <Card>
        <div className="flex items-center gap-2 mb-3">
          <Shield className="h-4 w-4 text-[var(--accent)]" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Model License Audit Inventory ({MODEL_CATALOG.length} cataloged models)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
              <tr>
                <th className="py-2 pr-4">Model</th>
                <th className="py-2 pr-4">Task</th>
                <th className="py-2 pr-4">License</th>
                <th className="py-2 pr-4">Commercial Default</th>
                <th className="py-2">Repository</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {MODEL_CATALOG.map((m) => (
                <tr key={m.id}>
                  <td className="py-2 pr-4 font-medium text-[var(--text-primary)]">{m.name}</td>
                  <td className="py-2 pr-4 font-mono-code uppercase">{m.task}</td>
                  <td className="py-2 pr-4">{m.license}</td>
                  <td className="py-2 pr-4">
                    <Badge variant={m.commercialAllowed ? 'success' : 'warning'}>
                      {m.commercialAllowed ? 'Allowed' : 'Opt-In Only'}
                    </Badge>
                  </td>
                  <td className="py-2 font-mono-code text-[var(--text-secondary)]">{m.repoId}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
