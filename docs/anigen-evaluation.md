# AniGen evaluation

Status: research plus one local inference test; not integrated. This is a scoped step for [issue #50](https://github.com/rwrife/CharacterStudio/issues/50), not completion of the issue. With explicit approval, the checkpoints were downloaded on 2026-12-15 for the test below; nothing from them is committed or bundled.

## Upstream evidence

Reviewed on 2026-12-15: [AniGen source at `c49db3d`](https://github.com/VAST-AI-Research/AniGen/tree/c49db3d6b466537a02ccf2286688903d77af7e4f) and [Hugging Face model card at `53af954`](https://huggingface.co/VAST-AI/AniGen/blob/53af954e283b42fcd8d3739a43514196f8093d10/README.md).

- Upstream describes a single-image-to-3D pipeline that predicts a rigged mesh. Its [`example.py`](https://github.com/VAST-AI-Research/AniGen/blob/c49db3d6b466537a02ccf2286688903d77af7e4f/example.py) writes `mesh.glb`, a separate `skeleton.glb` visualization, and `processed_image.png`. This is evidence of the demo's output files, not proof that the GLB passes CharacterStudio's skinned-mesh checks, deforms correctly, or accepts SOMA/Kimodo motion.
- The model card lists about **23 GB** of checkpoints and encoders. Inference also calls `ensure_ckpts()` before loading models. Do not run that path or fetch weights implicitly; a future adapter must make downloads explicit and report their size and provenance.
- The upstream README says the code is tested only on Linux, requires an NVIDIA GPU with at least 18 GB memory, and was verified on A800 and RTX 3090 GPUs. It lists CUDA 11.8 or 12.2. Python requirements conflict: the README says 3.8+, while `setup.sh` and `requirements.txt` specify 3.10+. The install script builds or installs CUDA extensions (`spconv`, PyTorch3D and nvdiffrast); its nvdiffrast wheel URL is Linux x86_64-specific. Windows ARM64 compatibility is not established by these instructions.
- This host was measured on 2026-12-15 as Windows ARM64 with an NVIDIA RTX Spark N1X, 31,232 MiB total GPU memory and 28,926 MiB free, driver 621.14; `nvcc` was not found on PATH. The reported free VRAM exceeds upstream's stated minimum; the local inference test below shows AniGen runs here only under WSL with a hand-built, patched toolchain. The host Python is 3.15.2, beyond the upstream's explicitly stated minimum and not used for the test.
- AniGen's source `LICENSE` is MIT, and the checkpoint card labels the weights MIT. The source also contains an NVIDIA instant-ngp-derived CUBVH component with a non-commercial/research-only license. AniGen's README explicitly says CUBVH is required for training and **not required for inference**, so that component alone does not establish an inference restriction. The model card includes DINOv2, DSINE and VGG checkpoints; their applicable licenses and notices, plus all runtime dependency licenses and the exact terms for distributing the combined weights, still need review before bundling or redistribution. No blanket commercial-use clearance is asserted.

## Local inference test (2026-12-15)

AniGen ran successfully once on this Windows ARM64 host inside WSL 2 (Ubuntu 26.04, aarch64), using the RTX Spark N1X (compute capability 12.1). This shows the model *can* run here; it does not yet establish a supportable install path.

**Inputs and downloads**
- Source at `c49db3d` and checkpoints pinned to Hugging Face revision `53af954` (`ckpts/**`: 214 files, about 21 GB on disk).
- Input: upstream sample `assets/cond_images/iron_boy.png`, seed 42 and `example.py` defaults (`ss_flow_solo`, `slat_flow_auto`, joint density 1).
- **Implicit runtime download:** image preprocessing calls `rembg.new_session('birefnet-general')`. On first run, this silently downloaded a 928 MB `BiRefNet-general-epoch_244.onnx` from the `danielgatis/rembg` GitHub releases into `~/.u2net`. An adapter must make this download explicit too, or supply its own background removal. Its license has not been reviewed.

**Result:** exit code 0 in 172 s wall time, including model loading. Peak GPU memory use was 15.6 GB, against a 2.6 GB desktop baseline (about 13 GB for AniGen). The run produced `mesh.glb` (1.8 MB), `skeleton.glb` and `processed_image.png`.

**Output checks**
- One mesh with 8,123 vertices and 9,444 triangles, plus normals, UVs and one embedded base-color texture. Bounds are about 1 × 1 × 0.28 units and Y-up.
- One skin with 24 joints and a single root (`joint_13`, generic names `joint_0`…`joint_23`). 22 joints influence vertices. Every vertex has weights that sum to 1.0, with no unweighted vertices.
- Bind pose is consistent: joint world × inverse bind matrix = identity, max error 0.0, and rest-pose linear blend skinning reproduces the mesh exactly. Rotating `joint_12` (the dominant joint for 1,455 vertices) by 45° moved 3,854 vertices, up to 0.385 units, with all values finite. This is a numerical sanity check, not a visual deformation-quality review.
- CharacterStudio's own validators in `src/main/export-validation.ts`: `validateDesignGlb` passes and reports the model as textured, and `validateCharacterGlb(path, false)` passes for a static skinned character. As expected, `validateCharacterGlb(path, true)` fails with "no skeletal rotation animation", because AniGen produces no animation.

**Environment needed (not upstream's documented path)**
- PyTorch 2.11.0+cu130 (aarch64) on Python 3.11, with a system CUDA 13.0 toolkit and gcc 14. CUDA 12.8 could not compile against Ubuntu 26.04's glibc 2.42 math headers. CUDA 13.0 still conflicted on `rsqrt`/`rsqrtf`, so the local `crt/math_functions.h` declarations were patched with `noexcept(true)`.
- spconv 2.3.8 and cumm 0.8.2, built from source for sm_120. No aarch64 CUDA wheels exist, and spconv pins `cumm<0.8`, so `--no-deps` was used. Two more local patches were needed: spconv treats the sm_121 device as sm_120 to use its prebuilt kernels, and cumm's NVRTC fallback had CCCL include and C++17 fixes, though that fallback still fails to compile.
- pytorch3d `main` at `590f163`, because v0.7.8 and v0.7.9 fail to link Pulsar under CUDA 13. nvdiffrast `main` at `253ac4f`, because v0.3.3's runtime JIT plugin does not load under PyTorch 2.11.
- xformers 0.0.36 with mslk 1.3.0+cu130 for sparse attention, and `XFORMERS_DISABLED=1` so bundled DINOv2 uses PyTorch SDPA. xformers has no fp32 kernel for this GPU.
- Also needed: `rtree`, which upstream does not declare, and `numpy<2`.

This toolchain is fragile and depends on local patches to third-party packages and the CUDA header. Do not treat it as a shippable runtime.

## Integration boundary

CharacterStudio's image-to-model workflow accepts an image and expects a GLB model, while its separate rig stage currently accepts a mesh. AniGen is image-to-rigged-mesh and also returns a separate skeleton visualization. Do not silently treat this as the existing mesh-only output or claim Animator compatibility: inspect the actual skinned GLB contract and test its skeleton, skin weights, axes, rest pose and deformation, then attempt real SOMA/Kimodo motion and animated GLB/FBX export.

Any integration must use the existing provider, consent, provenance, progress, cancellation, validation and visible desktop-MCP paths; preserve the original image and existing generation routes. Remote processing must remain explicitly approved. The upstream Linux-only setup and compile-time extensions are a significant platform gate for this local-first Windows ARM64 app; no supported custom or remote deployment path is established here.

## Remaining work before integration

1. Review licenses and notices for all included checkpoints and dependencies, including inference-time downloads such as the rembg BiRefNet model. The CUBVH training restriction should not be misrepresented as an inference restriction; obtain appropriate review before redistributing any restricted component.
2. Decide on a reproducible runtime: a pinned WSL/Linux environment with the patches above, a container, or an approved remote worker. The single successful run on this host does not make the current hand-patched toolchain supportable.
3. Run more representative reference images, including CharacterStudio's own generated character art, and inspect the results visually. Record runtime, VRAM use, material behavior, skeleton topology and failures. Verify that outputs stay fully local and that cancellation does not publish partial results.
4. Map AniGen's generic 24-joint skeleton to the humanoid rig that CharacterStudio's SOMA/Kimodo motion expects, or retarget motion onto it. Then test real animation and export an animated skinned GLB/FBX. Only then choose a provider-stage contract and implement reviewed UI/MCP coverage and focused tests.
