# Aetheros Performance Benchmark Baseline

> **Last Updated:** 2026-04-12
> **Task:** `P97-T3 — Proxy/plugin/rule benchmarking suite`
> **Commands:** `npm run benchmark`, `npm run benchmark:policy-cache`
> **Environment:** Node.js `v22.20.0` on `darwin arm64` · Apple M2 · 8 logical CPUs · 16 GB RAM

This file records the first measured local baseline from the shipped performance benchmark suite. These numbers are a workstation baseline for regression tracking, not a CI-enforced SLO.

## HTTP Runtime Scenarios

| Scenario | Throughput | p50 | p95 | p99 | Notes |
|----------|------------|-----|-----|-----|-------|
| Proxy throughput | 9,241 req/s | 2.42 ms | 3.49 ms | 6.14 ms | Streaming `GET /health` through the core proxy path with no plugins enabled. |
| Buffered request/response bodies | 3,896 req/s | 2.98 ms | 3.48 ms | 4.53 ms | `POST /echo` with logging request/response body capture enabled, outputs muted, and a 16,384-byte JSON payload. |

## In-Process Microbenchmarks

| Scenario | Throughput | p50 | p95 | p99 | Notes |
|----------|------------|-----|-----|-----|-------|
| Plugin pipeline latency | 97,559 ops/s | 0.009 ms | 0.013 ms | 0.018 ms | Full `runOnRequest()` + `runOnResponse()` cycle on a fresh context across three synchronous benchmark plugins. |
| Rule matching (10 rules) | 1,324,329 ops/s | 0.001 ms | 0.001 ms | 0.003 ms | Last-rule exact-path match across 10 compiled logging rules. |
| Rule matching (100 rules) | 151,107 ops/s | 0.006 ms | 0.008 ms | 0.009 ms | Last-rule exact-path match across 100 compiled logging rules. |
| Rule matching (500 rules) | 28,653 ops/s | 0.035 ms | 0.038 ms | 0.042 ms | Last-rule exact-path match across 500 compiled logging rules. |

## Companion Regression

`npm run benchmark:policy-cache` on the same machine produced:

- Requests/sec: `4,550`
- Policy cache hits: `54,602`
- Policy cache misses: `0`
- Policy cache hit rate: `100.00%`

## Method Notes

- The benchmark suite lives in `benchmarks/run.ts` and uses a keep-alive local load harness for the HTTP scenarios plus in-process percentile sampling for the plugin pipeline and rule engine hot paths.
- The buffered-body scenario deliberately enables request and response capture while muting local outputs so the measurement reflects buffering overhead rather than terminal logging throughput.
- The rule-matching scenarios intentionally match the last rule so the 10/100/500-rule tiers capture the full per-request scan cost at each scale point.
