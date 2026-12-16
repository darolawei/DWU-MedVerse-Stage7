# Run in 3D Slicer's Python console with a scalar volume loaded.
import slicer, numpy as np, json

def export_volume(node, path, modality='CT', stride=2):
    if stride < 1: raise ValueError('stride must be positive')
    a = np.asarray(slicer.util.arrayFromVolume(node))[::stride,::stride,::stride]
    if a.ndim != 3 or a.size > 8000000 or not np.isfinite(a).all():
        raise ValueError('Expected finite scalar volume <= 8 million voxels; increase stride')
    lo, hi = np.percentile(a, [2,98])
    center, width = (40,400) if modality.upper()=='CT' else (float((lo+hi)/2),max(1.,float(hi-lo)))
    with open(path,'w',encoding='utf-8') as f:
        json.dump(dict(shape=list(a.shape[::-1]),data=a.astype(float).ravel().tolist(),center=center,width=width,label=modality.upper()+' volume (voxel-index preview)'),f,allow_nan=False,separators=(',',':'))
# Example after reviewing permissions and de-identification:
# export_volume(slicer.util.getNode('YourVolume'), r'C:\Projects\volume.json', 'CT', 2)
