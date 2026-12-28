# Hi3D v1.0 evaluation

**Decision: defer integration.** This is a feasibility assessment for [issue #51](https://github.com/rwrife/CharacterStudio/issues/51). With explicit approval, the pinned weights and encoders were downloaded on 2026-12-28 for one local refinement test (below); nothing from them is committed or bundled.

## Contract and product fit

The upstream [API and CLI](https://github.com/hi3d-official/Hi3Dv1.0/blob/13657ad09afaa92e350b461a1cd66399e44a59c4/README.md#python-api) take one coarse mesh and a matching reference image. They return a new geometry-only mesh and the achieved resolution. The 512, 1024, and 1536 settings run one, two, or three sparse passes, respectively; the resolutions are not triangle counts. The mesh is recentered and normalized to unit maximum radius. It does not carry forward the source's UVs, textures, materials, skin weights, or world transform. Reuse an existing coarse asset rather than installing the optional Hunyuan3D-2mini example.

Designer has separate image-to-mesh and mesh-to-variation routes, but no refinement stage that requires both inputs. A future route should preserve the original and publish an explicitly untextured, unrigged variation only after `validateDesignGlb` accepts it. Passing that check does not demonstrate scale, silhouette, UV transfer, or Animator compatibility. Review alignment before applying any source transform, and test texture remapping separately; do not copy source material bindings to new topology. Use Animator's existing Blender fit/skin path, then validate the resulting skinned and animated exports. A raw refinement is not a skinned character.

## Runtime and assets

- The [verified upstream stack](https://github.com/hi3d-official/Hi3Dv1.0/blob/13657ad09afaa92e350b461a1cd66399e44a59c4/docs/installation.md) uses Linux, Python 3.10, PyTorch 2.5.0+cu124, CUDA 12.4, and a 96 GB NVIDIA H20. Upstream documents compute capability 8.0+, CUDA 12.0-12.5 and no CPU inference path. The inference stack uses spconv, FlashAttention (no fallback), and Triton. The H20 is a tested configuration, not a measured minimum.
- On 2026-12-22, `nvidia-smi` reported 28,224 MiB free on Windows ARM64 and 28,204 MiB free in WSL Ubuntu (`aarch64`) on the RTX Spark N1X (compute capability 12.1; 31,232 MiB total). WSL reported 903 GiB free on its root filesystem, Python 3.14.4 on PATH, and no `nvcc` on PATH. The [PyTorch cu124 index](https://download.pytorch.org/whl/cu124/torch/) lists no Linux aarch64 CUDA wheel for the tested Python 3.10/PyTorch 2.5.0+cu124 combination. A different stack must prove kernel compatibility before any checkpoint transfer; neither the reported free VRAM nor the device's compute capability establishes that it can run Hi3D.
- The [pinned refinement snapshot](https://huggingface.co/hi3d-official/Hi3Dv1.0/tree/23d1bace196f618265b4b0b9c90d95fa9a9b1df5) has 7.73 GB of weights. The separately loaded [DINOv2-large](https://huggingface.co/facebook/dinov2-large/tree/47b73eefe95e8d44ec3623f8890bd894b6ea2d6c) and [CLIP ViT-L/14](https://huggingface.co/openai/clip-vit-large-patch14/tree/32bd64288804d66eefd0ccbe215aa642df71cc41) safetensors add 2.93 GB: about 10.66 GB total before configs and runtime packages. The [loader](https://github.com/hi3d-official/Hi3Dv1.0/blob/13657ad09afaa92e350b461a1cd66399e44a59c4/sparc3d/pipelines/loader.py) requires all refinement files for a local model directory. Standard Hub loading defers the high-resolution transformer; sequential CPU offload loads both transformers and reduces their GPU residency, not the decoder's activation costs.

## Local refinement test (2026-12-28)

Hi3D ran successfully on this host in WSL 2 (Ubuntu 26.04, aarch64) on the RTX Spark N1X. This shows it *can* run here; it does not establish a supportable install path.

**Inputs and downloads**
- Source pinned to `13657ad`. Weights pinned to the revisions linked above: `Hi3Dv1.0` (7.3 GB on disk), `dinov2-large` (1.2 GB) and `clip-vit-large-patch14` (1.6 GB). The demo loaded them offline (`--local-files-only`, `HF_HUB_OFFLINE=1`), and the first runs made no other downloads.
- The matched input pair is AniGen's upstream sample `iron_boy.png` (preprocessed) and the coarse 8,123-vertex mesh that AniGen generated from it in the [AniGen evaluation](anigen-evaluation.md). This avoids the excluded Hi3D sample image, but neither input is project-owned.
- Command: `demo/refine_mesh.py --seed 0` with default steps (25), no CPU offload and no background removal.

**Results**

| Setting | Wall time (incl. load) | Peak GPU memory (baseline about 1.7 GB) | Vertices | Triangles | GLB size |
| --- | --- | --- | --- | --- | --- |
| 512 | 82 s | 9.6 GB | 356,500 | 713,142 | 12.8 MB |
| 1024 (default) | 232 s | 17.0 GB | 499,855 | 999,999 | 18.0 MB |

The 1536 setting was not tried. Each run exited with code 0.

**Output checks**
- Output is geometry only, as documented: a single primitive with `POSITION` only, and no normals, UVs, materials, textures or skin. Neither mesh is watertight.
- The output is renormalized. Bounds are about ±0.9 versus the coarse input's ±0.5, so the source transform and scale must be reapplied deliberately.
- In a quick shaded front and side preview against the coarse mesh, both settings recover much finer armor plating, helmet and pouch detail that matches the reference image. The silhouette and T-pose are preserved. This was a visual spot check, not a metric alignment test.
- In CharacterStudio's validators (`src/main/export-validation.ts`), `validateDesignGlb` accepts both meshes as untextured designs. It rejects them when a texture is required ("A plain mesh is not a completed textured result"). `validateCharacterGlb` rejects them as unskinned. That is expected: the result must go through texturing and Blender fit/skin before Animator.

**Environment used (not upstream's documented path)**
- Python 3.11 with PyTorch 2.11.0+cu130 aarch64, Triton 3.6.0 and accelerate 1.16.0, plus the system CUDA 13.0 toolkit and gcc 14.
- spconv 2.3.8 and cumm 0.8.2 were built from source for sm_120, because no aarch64 CUDA wheel exists. They were installed with `--no-deps` because spconv pins `cumm<0.8`. A local patch makes spconv treat this sm_121 device as sm_120, so it uses the prebuilt kernels. This is the same stack as the AniGen test.
- **FlashAttention was not used.** There is no aarch64 wheel, and a source build for sm_120 was abandoned. Instead, a local `flash_attn` stand-in implements the two varlen functions Hi3D calls (`flash_attn_varlen_qkvpacked_func` and `flash_attn_varlen_kvpacked_func`) with PyTorch `scaled_dot_product_attention`. It matched an fp32 reference within 5e-4 in fp16. Results and timings therefore reflect SDPA, not FlashAttention. Upstream says FlashAttention has no fallback, so a shipped runtime would need either a real FlashAttention build for this GPU or an upstream SDPA path.

This toolchain depends on local patches and a substitute attention module, so it is not shippable.

## License boundary

The [Hi3D Agreement v1.0](https://github.com/hi3d-official/Hi3Dv1.0/blob/13657ad09afaa92e350b461a1cd66399e44a59c4/LICENSE) covers specified code and eight model files, not unrestricted open source. Commercial integration is conditional: Section 7 requires prominent `Powered by Hi3D 1.0` branding, linked as specified where supported; Section 5 requires notification and a separate written-license application within 60 days after exceeding 200,000 MAU or reaching USD 1 million in monthly revenue, subject to the Agreement's aggregation and transition rules. Distribution carries license/NOTICE, modification-labeling, and downstream acceptable-use requirements. Standalone outputs containing no Hi3D Materials or Model Derivatives do not by themselves trigger those integration or distribution obligations.

The [third-party index](https://github.com/hi3d-official/Hi3Dv1.0/blob/13657ad09afaa92e350b461a1cd66399e44a59c4/THIRD_PARTY_LICENSES.md) preserves original Apache-2.0 and MIT terms and links separate DINOv2 and CLIP terms. Review the exact runtime and encoder terms before shipping; Hunyuan3D-2mini is separately licensed and not needed. Schedule 2 excludes the sample image from the Hi3D license, so use a project-owned or otherwise authorized mesh/image pair.

## Next validation gates

1. Decide on a reproducible runtime: a real FlashAttention build for sm_120/121, an upstream-supported SDPA path, a container, or an approved remote worker. The single successful run with the hand-patched stack above does not make it supportable. Review the exact runtime and encoder license terms.
2. Repeat with a project-owned mesh and image pair, including CharacterStudio's own generated characters. Measure alignment and silhouette metrically, try 1536 or CPU offload only if there is headroom, and decimate to a game-ready triangle budget. Verify that missing inputs, cancellation and memory failures never publish a partial artifact. Scheduler callbacks do not cover decoding or extraction.
3. Test texture remapping or re-texturing of the refined geometry, then Blender fit/skin and animated GLB/FBX export. Define an optional two-input stage in the existing provider architecture, with model provenance and visible desktop controls, only after those checks pass. No remote processing is enabled or required for this assessment.
