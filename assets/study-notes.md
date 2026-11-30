# CFD demo notes

## Lid-driven cavity at Re = 100

This case is the first reproducible CFD benchmark for the portfolio. The original Re = 10 tutorial is in lid-driven cavity/runs/cavity-tutorial. The Re = 100 exercise adds a published numerical comparison, mesh refinement, and a time-step check.

### 1. Set up the physics

The cavity is a square of side length $L=0.1$ m. The lid moves to the right at $U_\mathrm{lid}=1$ m/s and the other walls are stationary with no slip. The front and back faces use OpenFOAM's `empty` condition to model two-dimensional flow. With kinematic viscosity $\nu=0.001$ m²/s, the Reynolds number is $Re=U_\mathrm{lid}L/\nu=100$. The moving wall transfers momentum to the fluid and drives a clockwise primary circulation. We use `icoFoam` for time-dependent, laminar, incompressible flow.

Open the 40 × 40 case and read these inputs in order.

| File | What to look for |
| --- | --- |
| `0/U` | The lid velocity, stationary walls, and `empty` faces. |
| `constant/transportProperties` | The kinematic viscosity that sets the Reynolds number. |
| `system/blockMeshDict` | The domain scale and `(40 40 1)` cell counts. |
| `system/controlDict` | The time step, the 5 s end time, and the 1 s field output interval. |
| `system/fvSchemes` and `system/fvSolution` | Euler time discretization, linear convection, and the PISO pressure corrections used to enforce continuity. |

### 2. Run and check the case

Start Docker Desktop and run this from the repository root. A fresh output directory lets you replay the exercise while preserving the completed runs.

```bash
cd "lid-driven cavity"
export CFD_RUNS_DIR="$PWD/runs/replay"
bash benchmark/run_cavity.sh 40
```

The runner starts the official OpenCFD OpenFOAM v2512 container, copies the matching tutorial, and edits the case dictionaries. It runs these commands inside the container.

```bash
blockMesh
checkMesh
icoFoam
postProcess -func writeCellCentres -time '4,5'
```

- `blockMesh` builds the structured grid. Read `log.checkMesh` for the expected cell count and `Mesh OK.`
- `icoFoam` advances the flow from rest. Read `log.icoFoam` for the Courant number, continuity errors, and completed end time. The Courant number measures how far fluid moves relative to the cell size in one time step.
- `postProcess` writes cell-center coordinates `C` at 4 and 5 s. Pair these with the corresponding velocity field `U`. For this study, use a steadiness threshold of $10^{-4}$ of the lid speed for the largest velocity-component change anywhere on the grid. The analysis also reports the changes along both centerlines.

### 3. Compare against the reference

Reproduce the other cases and the quantitative plots. Use a Python environment with NumPy and Matplotlib. On this Mac, `~/miniforge3/envs/research_env/bin/python` provides Python 3.11, NumPy 2.4.0, and Matplotlib 3.10.8. Substitute that path for `python` below if the environment is inactive.

```bash
bash benchmark/run_cavity.sh 20 80 80-half-dt
python benchmark/analyze.py --runs-dir "$CFD_RUNS_DIR" \
    --output-dir results/cavity-re100-replay
```

Keep $\Delta t=0.001$ s across the three grids so that the main comparison changes the mesh spacing. Run the 80 × 80 mesh again at $\Delta t=0.0005$ s to isolate the time-step effect on the fine grid.

The analysis script averages the two cell rows or columns bordering each centerline. It then interpolates $u/U_\mathrm{lid}$ along the vertical centerline and $v/U_\mathrm{lid}$ along the horizontal centerline to the published coordinates. The RMSE uses the interior points, because the wall endpoint values are prescribed. [Ghia, Ghia & Shin (1982), Tables I–II](https://doi.org/10.1016/0021-9991%2882%2990058-4) · [Sandia's tabulation, Table 22.1-1](https://www.sandia.gov/app/uploads/sites/315/2025/10/Fuego_Verification_5_26.pdf#page=186)

### 4. Read the results

All four runs passed `checkMesh`, reached 5 s, and met the steadiness threshold. Each RMSE uses 15 interior reference points per component. The last three columns are normalized by the lid speed.

| Mesh | Peak Courant number | RMSE for $u/U_\mathrm{lid}$ | RMSE for $v/U_\mathrm{lid}$ | Largest field change, 4–5 s |
| --- | ---: | ---: | ---: | ---: |
| 20 × 20 | 0.168 | 0.00618 | 0.00616 | 2.00 × 10⁻¹⁰ |
| 40 × 40 | 0.369 | 0.00113 | 0.00426 | 1.68 × 10⁻⁸ |
| 80 × 80 | 0.769 | 0.00206 | 0.00488 | 3.63 × 10⁻⁷ |
| 80 × 80, half time step | 0.385 | 0.00206 | 0.00489 | 1.55 × 10⁻⁷ |

The largest difference between successive meshes at the reference locations drops from about 0.012 to 0.0032 of the lid speed. The 40 × 40 mesh happens to give the lowest RMSE against Ghia. These results demonstrate reduced mesh sensitivity over the tested range and show why agreement with a single reference and sensitivity to refinement are separate checks.

Halving the time step changes either fine-grid centerline by at most $1.94\times10^{-6}$ of the lid speed. The largest change anywhere on the grid is $2.98\times10^{-3}$ of the lid speed in the horizontal component at $(x/L,y/L)=(0.99375,0.99375)$, in the cell next to the corner where the moving lid meets the stationary right wall. This is why we check both the quantity used for the benchmark and the whole field.

Open the centerline overlays and full numerical summary together. The overlays show the profile shapes and the table quantifies differences that are difficult to see at full plot scale.

### 5. Visualize the flow in ParaView

The flow figure shows velocity magnitude and streamlines at the midplane of the nominal 80 × 80 run at 5 s. Follow the flow from the moving lid into the clockwise recirculation. You can open the case's `.foam` marker directly in ParaView, select `U`, and use a midplane Slice and a Stream Tracer.

To render the same figure from the `lid-driven cavity` directory, use `pvpython` from ParaView 6.2.0. On macOS it is under the app bundle's `Contents/bin` directory. The default command reads the completed run. Pass `--case "$CFD_RUNS_DIR/cavity-re100-80/cavity-re100-80.foam"` and a distinct `--output` to render a replay. [ParaView downloads](https://www.paraview.org/download/)

```bash
pvpython --force-offscreen-rendering benchmark/render_paraview.py
```

## Backward-facing step and tapered expansion

The second demo asks how a taper changes flow separation and total-pressure loss. The Driver–Seegmiller backward-facing step is the experimental baseline at $Re_H\approx36{,}000$. The measured reattachment distance is $x_r/H=6.26\pm0.10$, where $H=12.7$ mm is the step height. The tapered geometry is a design prediction. [Turbulence Modeling Resource benchmark](https://tmbwg.github.io/turbmodels/backstep_val.html)

1. **Set up the comparison.** Use the same prescribed inlet speed of 44.2 m/s, fluid properties, and inlet and outlet heights. Replace the abrupt drop in the lower wall with a ramp extending from $x/H=0$ to 4. Read generate_mesh.py for the parameterized geometry.
2. **Mesh and check.** Gmsh creates a one-cell-thick structured mesh with near-wall and expansion-zone refinement. `gmshToFoam` imports it. The runner assigns the OpenFOAM patch types and runs `checkMesh`. All four meshes passed. The step used 17,328 and 38,988 cells, and the taper used 14,208 and 31,968 cells. Maximum non-orthogonality was 15.61° across the four meshes. The first mesh attempts exposed excessive aspect ratios in the far upstream cells and helped set the final grading.
3. **Solve and monitor.** Use OpenFOAM v2512 in Docker with steady `simpleFoam` and $k$–$\omega$ SST. Read residual histories and continuity in `log.simpleFoam`. Check the pressure loss and reattachment over the final saved iterations, plus near-wall resolution in `yPlus`. Export cell centers, wall shear stress, and $y^+$ after the solve.
4. **Compare with measurements.** Find downstream baseline reattachment from the wall-shear sign change and compare the $x/H=4$ velocity profile with the experiment. Normalize that profile by the upstream center-channel velocity at $x/H=-4$. Compare the two baseline mesh levels before interpreting the design difference.
5. **Evaluate the taper.** Compare mass-flow-weighted total-pressure loss between $x/H=-4$ and 20. OpenFOAM's incompressible `p` is kinematic pressure, so add $|\mathbf{U}|^2/2$ to obtain kinematic total pressure. The section-to-section difference includes wall friction over that span. Plot both flow fields using the same streamwise velocity scale to show the reverse-flow region.

### Replay the workflow

Start Docker Desktop. From the repository root, run these commands in a shell with Python, NumPy, SciPy, and Matplotlib available for the analysis. The runner reuses the shipped mesh files. To regenerate meshes, set `CFD_MESH_DIR` to a fresh directory and `GMSH_PYTHON` to a Python environment with `gmsh==4.15.2`. Use ParaView 6.2.0's `pvpython` for the flow rendering script.

```bash
cd "tapered expansion"
export CFD_RUNS_DIR="$PWD/runs-replay"
bash run_case.sh step-nominal &&
bash run_case.sh taper-nominal &&
bash run_case.sh step-refined &&
bash run_case.sh taper-refined
python analyze.py --runs-dir "$CFD_RUNS_DIR" --output-dir results-replay
pvpython --force-offscreen-rendering render_paraview.py \
    --step "$CFD_RUNS_DIR/step-nominal" --taper "$CFD_RUNS_DIR/taper-nominal" \
    --output results-replay/flow-paraview.png
```

If a solve reaches its runtime cap, use `bash run_case.sh <case> --resume` to continue from the last saved iteration with the same numerical settings. Review the final iteration in `latest-time.txt` and check the last two saved values of reattachment and pressure loss before interpreting the case.

### Results and interpretation

| Case | Reattachment $x_r/H$ | Total-pressure loss coefficient $K$ | Reverse-flow area $A/H^2$ |
| --- | ---: | ---: | ---: |
| Step, nominal | 6.529 | 0.02313 | 2.298 |
| Step, refined | 6.529 | 0.02435 | 2.363 |
| Taper, nominal | 4.625 | 0.01418 | 0.018 |
| Taper, refined | 4.485 | 0.01472 | 0.005 |

$K$ is the drop in section-averaged kinematic total pressure divided by $U_\mathrm{inlet}^2/2$. Reverse-flow area is estimated on a common sampling grid for $0\leq x/H\leq15$, using $u/U_\mathrm{inlet}<-0.01$.

- **Experimental comparison.** The step prediction is 0.269 $H$ longer than the measured reattachment, outside the reported uncertainty band. The $x/H=4$ velocity-profile RMSE is about 0.041 of the upstream reference speed on both meshes.
- **Design comparison.** The nominal taper predicts 38.7% lower section-to-section loss and a much smaller reverse-flow region. The refined pair gives a 39.6% difference at iteration 3600. The small taper reverse-flow areas depend on the sampling and threshold.
- **Numerical checks.** All four runs reached the planned 3600 iterations, and the refined pair resumed from saved checkpoints. From 3400 to 3600, the refined step's loss coefficient moved 2.86%, above the 1% screening threshold. The other runs changed by less than 0.1%. Use the nominal pair for the headline and describe the refined step result as a sensitivity check with remaining iteration drift.

Experimental comparison · Streamline comparison · ParaView velocity comparison · Numerical summary

