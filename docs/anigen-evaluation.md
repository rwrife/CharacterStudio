# AniGen evaluation

Status: research only; not integrated or validated by inference. This is a scoped first step for [issue #50](https://github.com/rwrife/CharacterStudio/issues/50), not completion of the issue. No checkpoints, dependencies or sample assets were downloaded.

## Upstream evidence

Reviewed on 2026-12-15: [AniGen source at `c49db3d`](https://github.com/VAST-AI-Research/AniGen/tree/c49db3d6b466537a02ccf2286688903d77af7e4f) and [Hugging Face model card at `53af954`](https://huggingface.co/VAST-AI/AniGen/blob/53af954e283b42fcd8d3739a43514196f8093d10/README.md).

- Upstream describes a single-image-to-3D pipeline that predicts a rigged mesh. Its [`example.py`](https://github.com/VAST-AI-Research/AniGen/blob/c49db3d6b466537a02ccf2286688903d77af7e4f/example.py) writes `mesh.glb`, a separate `skeleton.glb` visualization, and `processed_image.png`. This is evidence of the demo's output files, not proof that the GLB passes CharacterStudio's skinned-mesh checks, deforms correctly, or accepts SOMA/Kimodo motion.
- The model card lists about **23 GB** of checkpoints and encoders. Inference also calls `ensure_ckpts()` before loading models. Do not run that path or fetch weights implicitly; a future adapter must make downloads explicit and report their size and provenance.
- The upstream README says the code is tested only on Linux, requires an NVIDIA GPU with at least 18 GB memory, and was verified on A800 and RTX 3090 GPUs. It lists CUDA 11.8 or 12.2. Python requirements conflict: the README says 3.8+, while `setup.sh` and `requirements.txt` specify 3.10+. The install script builds or installs CUDA extensions (`spconv`, PyTorch3D and nvdiffrast); its nvdiffrast wheel URL is Linux x86_64-specific. Windows ARM64 compatibility is not established by these instructions.
- This host was measured on 2026-12-15 as Windows ARM64 with an NVIDIA RTX Spark N1X, 31,232 MiB total GPU memory and 28,926 MiB free, driver 621.14; `nvcc` was not found on PATH. The reported free VRAM exceeds upstream's stated minimum, but this does not establish that AniGen, its CUDA toolchain or compiled dependencies work on this platform. The host Python is 3.15.2, beyond the upstream's explicitly stated minimum and not a verified environment.
- AniGen's source `LICENSE` is MIT, and the checkpoint card labels the weights MIT. The source also contains an NVIDIA instant-ngp-derived CUBVH component with a non-commercial/research-only license. AniGen's README explicitly says CUBVH is required for training and **not required for inference**, so that component alone does not establish an inference restriction. The model card includes DINOv2, DSINE and VGG checkpoints; their applicable licenses and notices, plus all runtime dependency licenses and the exact terms for distributing the combined weights, still need review before bundling or redistribution. No blanket commercial-use clearance is asserted.

## Integration boundary

CharacterStudio's image-to-model workflow accepts an image and expects a GLB model, while its separate rig stage currently accepts a mesh. AniGen is image-to-rigged-mesh and also returns a separate skeleton visualization. Do not silently treat this as the existing mesh-only output or claim Animator compatibility: inspect the actual skinned GLB contract and test its skeleton, skin weights, axes, rest pose and deformation, then attempt real SOMA/Kimodo motion and animated GLB/FBX export.

Any integration must use the existing provider, consent, provenance, progress, cancellation, validation and visible desktop-MCP paths; preserve the original image and existing generation routes. Remote processing must remain explicitly approved. The upstream Linux-only setup and compile-time extensions are a significant platform gate for this local-first Windows ARM64 app; no supported custom or remote deployment path is established here.

## Remaining work before integration

1. Review licenses and notices for all included checkpoints and dependencies, including inference-time downloads. The CUBVH training restriction should not be misrepresented as an inference restriction; obtain appropriate review before redistributing any restricted component.
2. With explicit approval for the approximately 23 GB model assets, check whether a supported Linux/NVIDIA environment is available. The current Windows ARM64 host has ample reported free VRAM, but AniGen's documented platform and CUDA builds do not verify this machine.
3. Run representative reference images through actual inference and record runtime, peak/free VRAM, geometry, skeleton and skin-weight validity, material behavior, and failures. Verify that outputs are fully local and cancellation does not publish partial results.
4. Test animation with the generated skeleton through CharacterStudio's SOMA/Kimodo pipeline and export an animated skinned GLB/FBX. Only then choose a provider-stage contract and implement reviewed UI/MCP coverage and focused tests.
