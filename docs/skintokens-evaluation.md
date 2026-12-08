# SkinTokens / TokenRig evaluation

Status: research only; not integrated or validated by inference. This is a first step for [issue #49](https://github.com/rwrife/CharacterStudio/issues/49), not an implementation of it. No model weights or third-party assets were downloaded for this evaluation.

## Upstream evidence

Reviewed on 2026-12-08: [SkinTokens source at 273b691](https://github.com/VAST-AI-Research/SkinTokens/tree/273b691d35989d71cd17ff2895fdc735097b92d1) and [checkpoint card at 79736ca](https://huggingface.co/VAST-AI/SkinTokens/blob/79736cad0fd84de384d5eede659b4ebd24effe33/README.md).

- Upstream describes a mesh-to-skeleton-and-skinning model. Its [demo](https://github.com/VAST-AI-Research/SkinTokens/blob/273b691d35989d71cd17ff2895fdc735097b92d1/demo.py) lists OBJ, FBX and GLB for directory input and writes GLB results. `--use_transfer` requests preservation of original texture and scale; those properties have not been independently tested. The demo starts a separate Blender Python service for export, connects to it through localhost, and the [service](https://github.com/VAST-AI-Research/SkinTokens/blob/273b691d35989d71cd17ff2895fdc735097b92d1/src/server/bpy_server.py) binds to all interfaces. It must not be exposed as-is by an integration.
- The checkpoint card says both the TokenRig and FSQ-CVAE checkpoints are needed, totaling approximately 1.6 GB. The [download script](https://github.com/VAST-AI-Research/SkinTokens/blob/273b691d35989d71cd17ff2895fdc735097b92d1/download.py) also downloads Qwen3-0.6B configuration files. Do not fetch these assets automatically as part of this evaluation.
- Upstream specifies an NVIDIA GPU with at least 14 GB of memory, Python 3.11 or newer and CUDA Toolkit 12.1 or newer. Its installation example uses PyTorch 2.7 CUDA 12.8 packages and [additional dependencies](https://github.com/VAST-AI-Research/SkinTokens/blob/273b691d35989d71cd17ff2895fdc735097b92d1/requirements.txt), including `bpy`. These are upstream requirements, not proof of compatibility with this project's Windows ARM64 environment. Free GPU memory, package availability, runtime and actual inference remain unverified.
- The upstream [source license](https://github.com/VAST-AI-Research/SkinTokens/blob/273b691d35989d71cd17ff2895fdc735097b92d1/LICENSE) is MIT; the checkpoint card labels its weights MIT, and the [Qwen3-0.6B card](https://huggingface.co/Qwen/Qwen3-0.6B) labels that model Apache-2.0. These labels do not establish the terms of every dependency, training-data source or redistributed package. Review their actual licenses and notices before distributing anything; no commercial-use or redistribution clearance is asserted here.

## Integration boundary

The existing `rig` AI stage accepts a mesh and expects a model output for mapped workflows, while Animator's guided Blender route prepares its own body rig. Animator's motion pipeline retargets SOMA motion to that prepared rig; an arbitrary generated skeleton or a skinned GLB alone does not establish compatibility. A future adapter must validate hierarchy, names, coordinate systems, rest pose and weights against the actual motion and export path, rather than relabeling upstream output as a compatible rig.

The upstream demo logs a non-`ok` export result and still appends its output path. A future adapter must independently verify a successful, complete skinned asset before publishing it; process exit or a returned filename alone is insufficient. Preserve the source asset, expose errors and cancellation, and use the existing provider, consent, provenance and visible desktop-control architecture. No remote execution or alternate rigging route is enabled by this document.

## Remaining work before integration

1. Review dependency and asset terms and obtain approval before downloading the checkpoints or any other gated or licensed assets. Verify Windows ARM64 package and CUDA support in an isolated environment; do not modify the existing ComfyUI environment.
2. With suitable hardware and approved assets, run representative generated and imported humanoids. Record free VRAM, runtime, preservation of texture and scale, skeleton and weight validity, deformation, and failures. Treat upstream requirements as distinct from measured results.
3. Determine whether the generated skeleton can be mapped to the existing SOMA motion and Blender export pipeline. Test actual motion application and animated skinned GLB/FBX exports, including mismatched rigs and invalid outputs. Keep guided rigging as the default until this is demonstrated.
4. Only if viable, implement an explicitly selected stage with hardware readiness, model provenance, progress, cancellation, accessible review, visible desktop MCP coverage, focused contract tests and an end-to-end inference-to-export test. Creature support is not assumed.
