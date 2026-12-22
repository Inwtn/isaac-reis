"""Builds the 3D dragon of the hero out of the drawing itself (public/hero/print.jpg).
      python scripts/dragon/build.py          numpy + scipy, and node for the images (sharp, installed with next)
   Writes print.webp, plate.jpg, map.png, dragon.webp and dragon.bin in public/hero, then web.cjs makes the light versions the page loads. About five minutes the first time; the redrawn
   print is kept in scripts/dragon/work, so later runs take about one (delete work/p4.npy after changing print.jpg).
   trace.py holds everything that was traced by hand, in print pixels (1672 x 941); map.png must exist already (scripts/hero_masks.py)."""
import subprocess, sys, os
H=os.path.dirname(os.path.abspath(__file__))
def run(*names):
    """side by side; any failure stops the build"""
    ps=[(n,subprocess.Popen([sys.executable,os.path.join(H,n+'.py')])) for n in names]; bad=[n for n,p in ps if p.wait()]
    if bad: sys.exit('failed: '+', '.join(bad))
if not os.path.exists(os.path.join(H,'work/p4.npy')): run('redraw')
run('sheet'); run('mask','scales'); run('layers'); run('hero','atlas'); run('mesh')
subprocess.run(['node',os.path.join(H,'web.cjs')],check=True)      # what the page downloads: phone sizes, lossless maps, version
