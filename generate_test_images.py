import os
import cv2
import numpy as np
import struct

def pack_rgb(r, g, b):
    # Pack rgb into float32 according to PCD standard
    rgb_int = (r << 16) | (g << 8) | b
    s = struct.pack('I', rgb_int)
    return struct.unpack('f', s)[0]

def save_pcd_ascii(filepath, points):
    # points: list of (x, y, z, rgb_float)
    num_points = len(points)
    with open(filepath, "w") as f:
        f.write("# .PCD v0.7 - Point Cloud Data file format\n")
        f.write("VERSION 0.7\n")
        f.write("FIELDS x y z rgb\n")
        f.write("SIZE 4 4 4 4\n")
        f.write("TYPE F F F F\n")
        f.write("COUNT 1 1 1 1\n")
        f.write(f"WIDTH {num_points}\n")
        f.write("HEIGHT 1\n")
        f.write("VIEWPOINT 0 0 0 1 0 0 0\n")
        f.write(f"POINTS {num_points}\n")
        f.write("DATA ascii\n")
        for p in points:
            f.write(f"{p[0]:.4f} {p[1]:.4f} {p[2]:.4f} {p[3]:.8e}\n")

def generate_mock_pcd_road(filepath):
    points = []
    
    # Pack colors
    c_gray = pack_rgb(80, 80, 80)
    c_white = pack_rgb(240, 240, 240)
    c_yellow = pack_rgb(230, 200, 20)
    c_blue = pack_rgb(30, 144, 255)    # Sedan
    c_orange = pack_rgb(255, 140, 0)   # Truck
    
    # 1. Generate Road Plane: X from -8 to 8, Y from 2 to 35, Z = -1.5 (Ground)
    for x in np.arange(-8.0, 8.0, 0.2):
        for y in np.arange(2.0, 35.0, 0.2):
            z = -1.5
            
            # Draw lane markings
            # Yellow center double dashed lines
            if abs(x) < 0.15 and (int(y) % 4 < 2):
                col = c_yellow
            # White solid side lines
            elif abs(abs(x) - 4.0) < 0.1:
                col = c_white
            else:
                col = c_gray
                
            points.append((x, y, z, col))
            
    # 2. Generate Vehicle 1: Sedan (Box at x = -1.8, y from 9 to 13, z from -1.5 to -0.5)
    # Box bounds: x: [-2.5, -1.1], y: [9, 13], z: [-1.5, -0.5]
    x_min, x_max = -2.5, -1.1
    y_min, y_max = 9.0, 13.0
    z_min, z_max = -1.5, -0.5
    
    # Sample points on the sedan box surface
    for x in np.arange(x_min, x_max + 0.05, 0.1):
        for y in np.arange(y_min, y_max + 0.05, 0.1):
            points.append((x, y, z_max, c_blue)) # Top
            points.append((x, y, z_min, c_blue)) # Bottom
            
    for x in np.arange(x_min, x_max + 0.05, 0.1):
        for z in np.arange(z_min, z_max + 0.05, 0.1):
            points.append((x, y_min, z, c_blue)) # Front
            points.append((x, y_max, z, c_blue)) # Back
            
    for y in np.arange(y_min, y_max + 0.05, 0.1):
        for z in np.arange(z_min, z_max + 0.05, 0.1):
            points.append((x_min, y, z, c_blue)) # Left
            points.append((x_max, y, z, c_blue)) # Right
            
    # 3. Generate Vehicle 2: Truck (Box at x = 2.0, y from 16 to 22, z from -1.5 to 1.0)
    # Box bounds: x: [1.3, 2.7], y: [16, 22], z: [-1.5, 1.0]
    tx_min, tx_max = 1.3, 2.7
    ty_min, ty_max = 16.0, 22.0
    tz_min, tz_max = -1.5, 1.0
    
    for x in np.arange(tx_min, tx_max + 0.05, 0.15):
        for y in np.arange(ty_min, ty_max + 0.05, 0.15):
            points.append((x, y, tz_max, c_orange)) # Top
            
    for x in np.arange(tx_min, tx_max + 0.05, 0.15):
        for z in np.arange(tz_min, tz_max + 0.05, 0.15):
            points.append((x, ty_min, z, c_orange)) # Front
            points.append((x, ty_max, z, c_orange)) # Back
            
    for y in np.arange(ty_min, ty_max + 0.05, 0.15):
        for z in np.arange(tz_min, tz_max + 0.05, 0.15):
            points.append((tx_min, y, z, c_orange)) # Left
            points.append((tx_max, y, z, c_orange)) # Right
            
    save_pcd_ascii(filepath, points)

def generate_mock_pcd_fisheye(filepath):
    points = []
    
    # Colors
    c_green = pack_rgb(0, 220, 0)
    c_gray = pack_rgb(100, 100, 100)
    c_orange = pack_rgb(255, 100, 0)
    
    # Generate concentric hemisphere domes / circles
    # Center at (0, 0, 0)
    for radius in [2, 4, 6, 8, 10]:
        # Circle points
        for theta in np.arange(0, 2*np.pi, 0.05):
            x = radius * np.cos(theta)
            y = radius * np.sin(theta)
            
            # Make a dome shape by varying Z based on radius
            z = -1.5 + np.sqrt(max(0, 100 - radius**2)) * 0.1
            points.append((x, y, z, c_gray))
            
    # Add a circular green ring at outer limit
    for theta in np.arange(0, 2*np.pi, 0.02):
        x = 12.0 * np.cos(theta)
        y = 12.0 * np.sin(theta)
        z = -1.5
        points.append((x, y, z, c_green))
        
    # Generate a curved vehicle shape (orange arcs)
    for radius in np.arange(5.0, 6.0, 0.1):
        for theta in np.arange(0.5, 1.2, 0.02):
            x = radius * np.cos(theta)
            y = radius * np.sin(theta)
            for z in np.arange(-1.5, 0.0, 0.2):
                points.append((x, y, z, c_orange))
                
    save_pcd_ascii(filepath, points)

def generate_test_images():
    output_dir = "test_images"
    os.makedirs(output_dir, exist_ok=True)
    
    # 1. Generate Normal Image
    normal_img = np.zeros((600, 800, 3), dtype=np.uint8)
    normal_img[:] = (40, 40, 40)
    cv2.line(normal_img, (0, 300), (800, 300), (0, 255, 255), 2)
    cv2.line(normal_img, (0, 450), (800, 450), (255, 255, 255), 1)
    cv2.rectangle(normal_img, (150, 180), (320, 260), (180, 100, 50), -1)
    cv2.putText(normal_img, "Sedan Mock", (160, 210), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 1)
    cv2.rectangle(normal_img, (450, 320), (700, 430), (50, 180, 240), -1)
    cv2.putText(normal_img, "Truck Mock", (460, 360), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 0, 0), 2)
    cv2.imwrite(os.path.join(output_dir, "road_scene.jpg"), normal_img)
    
    # Generate Road PCD
    generate_mock_pcd_road(os.path.join(output_dir, "road_scene.pcd"))
    
    # 2. Generate Fisheye Image
    fisheye_img = np.zeros((800, 800, 3), dtype=np.uint8)
    cx, cy = 400, 400
    r_max = 380
    for r in range(50, r_max, 50):
        cv2.circle(fisheye_img, (cx, cy), r, (80, 80, 80), 1)
        cv2.putText(fisheye_img, f"R={r}", (cx + r - 20, cy - 5), cv2.FONT_HERSHEY_SIMPLEX, 0.3, (120, 120, 120), 1)
    for angle in range(0, 360, 30):
        rad = np.deg2rad(angle)
        x2 = int(cx + r_max * np.cos(rad))
        y2 = int(cy + r_max * np.sin(rad))
        cv2.line(fisheye_img, (cx, cy), (x2, y2), (60, 60, 60), 1)
    cv2.circle(fisheye_img, (cx, cy), r_max, (0, 255, 0), 2)
    cv2.ellipse(fisheye_img, (cx, cy), (220, 220), 0, 30, 75, (0, 165, 255), 30)
    cv2.putText(fisheye_img, "Fisheye Target", (cx + 120, cy + 120), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 255, 255), 1)
    cv2.imwrite(os.path.join(output_dir, "fisheye_concentric.jpg"), fisheye_img)
    
    # Generate Fisheye PCD
    generate_mock_pcd_fisheye(os.path.join(output_dir, "fisheye_concentric.pcd"))
    
    print(f"Generated test JPEGs and mock PCD point clouds successfully in ./{output_dir}")

if __name__ == "__main__":
    generate_test_images()
