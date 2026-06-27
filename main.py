import os
import glob
import urllib.parse
from typing import Dict, List, Optional
from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse, StreamingResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
import cv2
import numpy as np
import io

app = FastAPI(title="Vehicle Bounding Box Annotation Tool")

# Support standard image extensions
IMAGE_EXTENSIONS = ("*.png", "*.jpg", "*.jpeg", "*.bmp", "*.webp", "*.PNG", "*.JPG", "*.JPEG", "*.BMP", "*.WEBP")

class AnnotationItem(BaseModel):
    id: str
    box: List[float]  # [x, y, width, height]
    category: str
    image_width: int
    image_height: int

class SaveAnnotationsRequest(BaseModel):
    folder: str
    annotations: Dict[str, List[AnnotationItem]]  # filename -> list of annotations
    manual_pcds: Optional[Dict[str, str]] = None   # filename -> manual PCD file path

class ExportYoloRequest(BaseModel):
    folder: str
    annotations: Dict[str, List[AnnotationItem]]
    classes: List[str]

def dewarp_fisheye_cylindrical(img, cx_offset: float = 0, cy_offset: float = 0, radius: Optional[float] = None, fov_scale: float = 1.0):
    h, w = img.shape[:2]
    xc = w / 2 + cx_offset
    yc = h / 2 + cy_offset
    
    if radius is None or radius <= 0:
        radius = min(w, h) / 2
        
    radius = radius * fov_scale
    
    # Output size matches input
    out_w, out_h = w, h
    
    # Create coordinate grid for destination image (polar mapping)
    theta = np.linspace(-np.pi, np.pi, out_w)
    r = np.linspace(0, radius, out_h)
    
    theta_grid, r_grid = np.meshgrid(theta, r)
    
    # Map back to source coordinates
    map_x = xc + r_grid * np.cos(theta_grid)
    map_y = yc + r_grid * np.sin(theta_grid)
    
    map_x = map_x.astype(np.float32)
    map_y = map_y.astype(np.float32)
    
    return cv2.remap(img, map_x, map_y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(30, 30, 35))

def dewarp_fisheye_rectilinear(img, cx_offset: float = 0, cy_offset: float = 0, strength: float = 0.5, zoom: float = 1.0):
    h, w = img.shape[:2]
    xc = w / 2 + cx_offset
    yc = h / 2 + cy_offset
    
    # Create grid
    u, v = np.meshgrid(np.arange(w), np.arange(h))
    
    # Normalize coordinates relative to center
    x = (u - xc)
    y = (v - yc)
    r = np.sqrt(x**2 + y**2)
    
    r_safe = np.where(r == 0, 1.0, r)
    
    # Apply standard division distortion model: rd = r * (1 + k1 * r^2)
    # Normalize by max possible radius to keep parameters human-readable
    max_r = np.sqrt(xc**2 + yc**2)
    
    # Let strength control the coefficient k1
    rd = r * (1 + strength * (r / max_r)**2) / zoom
    
    map_x = xc + x * (rd / r_safe)
    map_y = yc + y * (rd / r_safe)
    
    map_x = map_x.astype(np.float32)
    map_y = map_y.astype(np.float32)
    
    return cv2.remap(img, map_x, map_y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(30, 30, 35))

@app.get("/api/images")
def get_images(
    image_folder: Optional[str] = None,
    pcd_folder: Optional[str] = None,
    folder: Optional[str] = None
):
    img_dir = image_folder or folder
    if not img_dir:
        raise HTTPException(status_code=400, detail="Image folder path is required.")
        
    decoded_img_dir = urllib.parse.unquote(img_dir).strip()
    if not os.path.exists(decoded_img_dir):
        raise HTTPException(status_code=400, detail=f"Image folder path does not exist: {decoded_img_dir}")
    if not os.path.isdir(decoded_img_dir):
        raise HTTPException(status_code=400, detail="Image path is not a directory.")
        
    # Scan image files
    image_files = []
    for ext in IMAGE_EXTENSIONS:
        pattern = os.path.join(decoded_img_dir, ext)
        image_files.extend(glob.glob(pattern))
    image_files = sorted(list(set(image_files)))
    
    # Scan PCD files if a separate PCD folder is provided
    pcd_files_map = {}
    if pcd_folder:
        decoded_pcd_dir = urllib.parse.unquote(pcd_folder).strip()
        if os.path.exists(decoded_pcd_dir) and os.path.isdir(decoded_pcd_dir):
            pcd_patterns = os.path.join(decoded_pcd_dir, "*.pcd")
            all_pcds = glob.glob(pcd_patterns)
            # Also search recursively or check uppercase extensions just in case
            all_pcds.extend(glob.glob(os.path.join(decoded_pcd_dir, "*.PCD")))
            
            for filepath in set(all_pcds):
                filename = os.path.basename(filepath)
                # Key by base filename (no extension)
                base_no_ext, _ = os.path.splitext(filename)
                pcd_files_map[base_no_ext.lower()] = filepath
                # Also match full filename (e.g. frame.jpg -> frame.jpg.pcd)
                pcd_files_map[filename.lower()] = filepath
                
    result = []
    for filepath in image_files:
        filename = os.path.basename(filepath)
        base_no_ext, _ = os.path.splitext(filename)
        
        has_pcd = False
        pcd_filepath = None
        
        if pcd_folder:
            # Look up in the PCD folder map
            if base_no_ext.lower() in pcd_files_map:
                has_pcd = True
                pcd_filepath = pcd_files_map[base_no_ext.lower()]
            elif filename.lower() in pcd_files_map:
                has_pcd = True
                pcd_filepath = pcd_files_map[filename.lower()]
        else:
            # Fallback: Look inside the same folder as the image
            fallback_pcd = base_no_ext + ".pcd"
            fallback_pcd_path = os.path.join(decoded_img_dir, fallback_pcd)
            if os.path.exists(fallback_pcd_path):
                has_pcd = True
                pcd_filepath = fallback_pcd_path
                
        result.append({
            "name": filename,
            "path": filepath,
            "has_pcd": has_pcd,
            "pcd_path": pcd_filepath if has_pcd else None
        })
        
    return {"images": result}

@app.get("/api/browse-dir")
def browse_dir(path: Optional[str] = ""):
    # If path is empty, default to user home directory
    if not path or not path.strip():
        target_path = os.path.expanduser("~")
    else:
        target_path = os.path.expanduser(urllib.parse.unquote(path).strip())
        
    abs_path = os.path.abspath(target_path)
    
    # Fallback to home if path doesn't exist
    if not os.path.exists(abs_path):
        abs_path = os.path.abspath(os.path.expanduser("~"))
        
    subdirs = []
    pcd_files = []
    try:
        for item in os.listdir(abs_path):
            item_path = os.path.join(abs_path, item)
            # Skip hidden files/folders
            if item.startswith('.'):
                continue
            if os.path.isdir(item_path):
                subdirs.append(item)
            elif os.path.isfile(item_path) and item.lower().endswith(".pcd"):
                pcd_files.append(item)
    except Exception as e:
        # Ignore permission/read errors
        pass
        
    subdirs.sort()
    pcd_files.sort()
    
    # Calculate parent path (empty if already at filesystem root)
    parent_path = os.path.dirname(abs_path)
    if parent_path == abs_path:
        parent_path = ""
        
    return {
        "current_path": abs_path,
        "parent_path": parent_path,
        "subdirs": subdirs,
        "pcd_files": pcd_files
    }

@app.get("/api/pcd")
def get_pcd(path: str):
    decoded_path = urllib.parse.unquote(path).strip()
    if not os.path.exists(decoded_path):
        raise HTTPException(status_code=404, detail="PCD file not found")
    if not decoded_path.lower().endswith(".pcd"):
        raise HTTPException(status_code=400, detail="Invalid file type. Only PCD is allowed.")
    return FileResponse(decoded_path, media_type="application/octet-stream")

@app.get("/api/image")
def get_image(
    path: str,
    dewarp: bool = False,
    dewarp_type: str = "cylindrical",  # "cylindrical" or "rectilinear"
    cx_offset: float = 0,
    cy_offset: float = 0,
    radius: Optional[float] = None,
    fov_scale: float = 1.0,
    strength: float = 0.5,
    zoom: float = 1.0
):
    decoded_path = urllib.parse.unquote(path).strip()
    if not os.path.exists(decoded_path):
        raise HTTPException(status_code=404, detail="Image not found")
        
    if not dewarp:
        return FileResponse(decoded_path)
        
    # Read image using OpenCV
    img = cv2.imread(decoded_path)
    if img is None:
        raise HTTPException(status_code=400, detail="Could not load image using OpenCV")
        
    # Apply selected dewarp
    if dewarp_type == "cylindrical":
        processed = dewarp_fisheye_cylindrical(
            img, 
            cx_offset=cx_offset, 
            cy_offset=cy_offset, 
            radius=radius, 
            fov_scale=fov_scale
        )
    else:
        processed = dewarp_fisheye_rectilinear(
            img,
            cx_offset=cx_offset,
            cy_offset=cy_offset,
            strength=strength,
            zoom=zoom
        )
        
    # Encode back to jpeg to stream
    success, encoded_img = cv2.imencode(".jpg", processed, [cv2.IMWRITE_JPEG_QUALITY, 90])
    if not success:
        raise HTTPException(status_code=500, detail="Failed to encode processed image")
        
    return StreamingResponse(io.BytesIO(encoded_img.tobytes()), media_type="image/jpeg")

@app.get("/api/annotations")
def get_annotations(folder: str):
    decoded_folder = urllib.parse.unquote(folder).strip()
    annotations_file = os.path.join(decoded_folder, "annotations.json")
    if os.path.exists(annotations_file):
        try:
            with open(annotations_file, "r", encoding="utf-8") as f:
                import json
                data = json.load(f)
                return data
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Error reading annotations file: {str(e)}")
    return {"annotations": {}}

@app.post("/api/annotations")
def save_annotations(request: SaveAnnotationsRequest):
    folder = request.folder.strip()
    if not os.path.exists(folder) or not os.path.isdir(folder):
        raise HTTPException(status_code=400, detail="Invalid folder path")
        
    annotations_file = os.path.join(folder, "annotations.json")
    try:
        # Convert Pydantic model to dict
        data = {
            "annotations": {k: [item.dict() for item in v] for k, v in request.annotations.items()},
            "manual_pcds": request.manual_pcds or {}
        }
        with open(annotations_file, "w", encoding="utf-8") as f:
            import json
            json.dump(data, f, indent=4, ensure_ascii=False)
        return {"status": "success", "message": "Annotations saved successfully"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error saving annotations: {str(e)}")

@app.post("/api/export/yolo")
def export_yolo(request: ExportYoloRequest):
    folder = request.folder.strip()
    if not os.path.exists(folder) or not os.path.isdir(folder):
        raise HTTPException(status_code=400, detail="Invalid folder path")
        
    try:
        # Write classes.txt
        classes_file = os.path.join(folder, "classes.txt")
        with open(classes_file, "w", encoding="utf-8") as f:
            for cls in request.classes:
                f.write(f"{cls}\n")
                
        # Class to index map
        class_to_idx = {cls: idx for idx, cls in enumerate(request.classes)}
        
        # Write individual YOLO txt files
        count = 0
        for filename, annos in request.annotations.items():
            if not annos:
                continue
                
            base_name, _ = os.path.splitext(filename)
            yolo_file_path = os.path.join(folder, f"{base_name}.txt")
            
            with open(yolo_file_path, "w", encoding="utf-8") as f:
                for ann in annos:
                    if ann.category not in class_to_idx:
                        continue
                    
                    class_idx = class_to_idx[ann.category]
                    # box coordinates [x, y, w, h] are top-left relative coordinates in image pixels
                    x, y, w, h = ann.box
                    img_w, img_h = ann.image_width, ann.image_height
                    
                    if img_w <= 0 or img_h <= 0:
                        continue
                        
                    # YOLO expects center_x, center_y, width, height (all normalized 0 to 1)
                    x_center = (x + w / 2.0) / img_w
                    y_center = (y + h / 2.0) / img_h
                    norm_w = w / img_w
                    norm_h = h / img_h
                    
                    # Clamp values to [0.0, 1.0] to be safe
                    x_center = max(0.0, min(1.0, x_center))
                    y_center = max(0.0, min(1.0, y_center))
                    norm_w = max(0.0, min(1.0, norm_w))
                    norm_h = max(0.0, min(1.0, norm_h))
                    
                    f.write(f"{class_idx} {x_center:.6f} {y_center:.6f} {norm_w:.6f} {norm_h:.6f}\n")
            count += 1
            
        return {"status": "success", "message": f"Successfully exported YOLO format labels for {count} images."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error exporting YOLO annotations: {str(e)}")

# Mount the static files directory
# Note: Put this at the end so it doesn't block API routes
static_path = os.path.join(os.path.dirname(__file__), "static")
if not os.path.exists(static_path):
    os.makedirs(static_path)
    
app.mount("/", StaticFiles(directory=static_path, html=True), name="static")

if __name__ == "__main__":
    import uvicorn
    import sys
    
    # Check if application is running in a PyInstaller bundle (frozen)
    is_frozen = getattr(sys, 'frozen', False)
    
    if is_frozen:
        # In frozen mode, run the app object directly (reload is not supported)
        print("Running in compiled executable mode...")
        uvicorn.run(app, host="127.0.0.1", port=8000)
    else:
        # Development mode with hot-reload enabled
        uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)

