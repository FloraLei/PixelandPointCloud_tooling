import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PCDLoader } from 'three/addons/loaders/PCDLoader.js';

// 3D Viewer Class
class PCDViewer {
    constructor() {
        this.container = document.getElementById('pcd-viewport');
        this.loadingOverlay = document.getElementById('pcd-loading');
        this.noDataOverlay = document.getElementById('pcd-no-data');
        this.card = document.getElementById('pcd-overlay-card');
        this.coordAEl = document.getElementById('pcd-coord-a');
        this.coordBEl = document.getElementById('pcd-coord-b');
        this.distanceEl = document.getElementById('pcd-distance');
        
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.controls = null;
        this.pcdPointsMesh = null;
        
        // Point visual configurations
        this.pointSize = 0.05;
        this.colorMode = 'intensity'; // 'single', 'intensity', 'height', 'rgb'
        this.originalColorAttribute = null;
        
        // Raycasting and selection state
        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();
        
        this.pointA = null;
        this.pointB = null;
        this.markerA = null;
        this.markerB = null;
        this.line = null;
        
        this.init();
    }
    
    init() {
        const width = this.container.clientWidth || 400;
        const height = this.container.clientHeight || 400;
        
        // 1. Scene
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x0a0a0c);
        
        // 2. Camera
        this.camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);
        this.camera.position.set(0, -10, 5); // Look from Lidar perspective (y is forward, z is up)
        this.camera.up.set(0, 0, 1); // Z is up
        
        // 3. Renderer
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(width, height);
        this.renderer.setPixelRatio(window.devicePixelRatio);
        this.container.appendChild(this.renderer.domElement);
        
        // 4. Controls
        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.05;
        this.controls.maxPolarAngle = Math.PI / 2 + 0.1; // Limit rotation below ground
        
        // 5. Lights (for markers)
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
        this.scene.add(ambientLight);
        
        const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
        dirLight.position.set(0, 0, 20);
        this.scene.add(dirLight);
        
        // 6. Grid Helper (adds depth reference)
        const gridHelper = new THREE.GridHelper(40, 40, 0x303038, 0x1c1c22);
        gridHelper.rotation.x = Math.PI / 2; // Lie flat on Z=-1.5 (default road plane height)
        gridHelper.position.z = -1.5;
        this.scene.add(gridHelper);
        
        // 7. Event Listeners
        this.container.addEventListener('dblclick', (e) => this.onViewportDoubleClick(e));
        
        // Setup simple axis helper
        const axesHelper = new THREE.AxesHelper(3);
        axesHelper.position.set(0, 0, -1.49);
        this.scene.add(axesHelper);
        
        // Start Render Loop
        this.animate();
    }
    
    animate() {
        requestAnimationFrame(() => this.animate());
        if (this.controls) this.controls.update();
        if (this.renderer && this.scene && this.camera) {
            this.renderer.render(this.scene, this.camera);
        }
    }
    
    resize() {
        if (!this.container || !this.renderer) return;
        const width = this.container.clientWidth;
        const height = this.container.clientHeight;
        
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(width, height);
    }
    
    // -------------------------------------------------------------
    // PCD Point Cloud Loader
    // -------------------------------------------------------------
    loadPCD(pcdUrl) {
        // Clear old state
        this.clearPCD();
        this.clearSelection();
        
        this.loadingOverlay.classList.remove('hidden');
        this.noDataOverlay.classList.add('hidden');
        
        const loader = new PCDLoader();
        loader.load(
            pcdUrl,
            (points) => {
                this.pcdPointsMesh = points;
                
                // Backup original color attribute if it exists
                if (points.geometry.attributes.color) {
                    this.originalColorAttribute = points.geometry.attributes.color.clone();
                }
                
                // Ensure color attribute exists so we can update it dynamically
                if (!points.geometry.attributes.color) {
                    const count = points.geometry.attributes.position.count;
                    const colorsArray = new Float32Array(count * 3);
                    points.geometry.setAttribute('color', new THREE.BufferAttribute(colorsArray, 3));
                }
                
                // Keep vertexColors = true to avoid WebGL recompiles when changing modes
                points.material.vertexColors = true;
                points.material.color.setHex(0xffffff); // reset base color
                
                this.scene.add(points);
                
                // Apply point size and coloring mode
                this.setPointSize(this.pointSize);
                this.setColorMode(this.colorMode);
                
                // Automatically center view on Point Cloud bounding box
                points.geometry.computeBoundingBox();
                const bbox = points.geometry.boundingBox;
                const center = new THREE.Vector3();
                bbox.getCenter(center);
                
                // Position camera slightly behind and above the lidar origin (0,0,0) or center
                this.controls.target.copy(center);
                
                // Standard default view
                this.camera.position.set(0, -12, 6);
                this.controls.update();
                
                this.loadingOverlay.classList.add('hidden');
            },
            // Progress
            (xhr) => {
                // console.log((xhr.loaded / xhr.total * 100) + '% loaded');
            },
            // Error
            (err) => {
                console.error("加载 PCD 点云失败", err);
                this.loadingOverlay.classList.add('hidden');
                this.noDataOverlay.classList.remove('hidden');
            }
        );
    }
    
    clearPCD() {
        if (this.pcdPointsMesh) {
            this.scene.remove(this.pcdPointsMesh);
            this.pcdPointsMesh.geometry.dispose();
            if (Array.isArray(this.pcdPointsMesh.material)) {
                this.pcdPointsMesh.material.forEach(m => m.dispose());
            } else {
                this.pcdPointsMesh.material.dispose();
            }
            this.pcdPointsMesh = null;
        }
        this.originalColorAttribute = null;
    }
    
    showNoData() {
        this.clearPCD();
        this.clearSelection();
        this.loadingOverlay.classList.add('hidden');
        this.noDataOverlay.classList.remove('hidden');
    }
    
    // -------------------------------------------------------------
    // Setters for Point size and coloring modes
    // -------------------------------------------------------------
    setPointSize(size) {
        this.pointSize = size;
        if (this.pcdPointsMesh) {
            this.pcdPointsMesh.material.size = size;
            this.pcdPointsMesh.material.needsUpdate = true;
        }
    }
    
    setColorMode(mode) {
        this.colorMode = mode;
        if (!this.pcdPointsMesh) return;
        
        const points = this.pcdPointsMesh;
        const geometry = points.geometry;
        
        // Ensure color attribute exists
        if (!geometry.attributes.color) {
            const count = geometry.attributes.position.count;
            const colorsArray = new Float32Array(count * 3);
            geometry.setAttribute('color', new THREE.BufferAttribute(colorsArray, 3));
        }
        
        const colors = geometry.attributes.color.array;
        const count = geometry.attributes.color.count; // This is the buffer size / 3
        
        if (mode === 'single') {
            for (let i = 0; i < count; i++) {
                colors[i * 3] = 0.02;     // R (cyan #06b6d4)
                colors[i * 3 + 1] = 0.71; // G
                colors[i * 3 + 2] = 0.83; // B
            }
            geometry.attributes.color.needsUpdate = true;
            points.material.needsUpdate = true;
            
        } else if (mode === 'intensity') {
            if (geometry.attributes.intensity) {
                const intensities = geometry.attributes.intensity.array;
                
                let minI = Infinity, maxI = -Infinity;
                for (let i = 0; i < count; i++) {
                    if (intensities[i] < minI) minI = intensities[i];
                    if (intensities[i] > maxI) maxI = intensities[i];
                }
                const range = (maxI - minI) || 1.0;
                const colorObj = new THREE.Color();
                
                for (let i = 0; i < count; i++) {
                    const norm = (intensities[i] - minI) / range;
                    // Intensity color gradient: HSL hue 240 (blue) to 0 (red)
                    colorObj.setHSL((1.0 - norm) * 0.7, 1.0, 0.5);
                    colors[i * 3] = colorObj.r;
                    colors[i * 3 + 1] = colorObj.g;
                    colors[i * 3 + 2] = colorObj.b;
                }
                geometry.attributes.color.needsUpdate = true;
                points.material.needsUpdate = true;
            } else {
                // Fallback to height coloring if no intensity is present
                this.setColorMode('height');
            }
            
        } else if (mode === 'height') {
            const positions = geometry.attributes.position.array;
            
            let minZ = Infinity, maxZ = -Infinity;
            for (let i = 0; i < count; i++) {
                const z = positions[i * 3 + 2];
                if (z < minZ) minZ = z;
                if (z > maxZ) maxZ = z;
            }
            // Height range bound mapping
            const baseMin = Math.max(-1.8, minZ);
            const baseMax = Math.min(1.5, maxZ);
            const range = (baseMax - baseMin) || 1.0;
            const colorObj = new THREE.Color();
            
            for (let i = 0; i < count; i++) {
                const z = positions[i * 3 + 2];
                const norm = Math.max(0.0, Math.min(1.0, (z - baseMin) / range));
                // Height gradient: purple/blue to yellow/red
                colorObj.setHSL((1.0 - norm) * 0.75, 1.0, 0.5);
                colors[i * 3] = colorObj.r;
                colors[i * 3 + 1] = colorObj.g;
                colors[i * 3 + 2] = colorObj.b;
            }
            geometry.attributes.color.needsUpdate = true;
            points.material.needsUpdate = true;
            
        } else if (mode === 'rgb') {
            if (this.originalColorAttribute) {
                const origColors = this.originalColorAttribute.array;
                for (let i = 0; i < count * 3; i++) {
                    colors[i] = origColors[i];
                }
                geometry.attributes.color.needsUpdate = true;
                points.material.needsUpdate = true;
            } else {
                // Fallback to single color if no RGB vertex colors exist
                this.setColorMode('single');
            }
        }
    }
    
    // -------------------------------------------------------------
    // Double click Raycaster (Pick Point)
    // -------------------------------------------------------------
    onViewportDoubleClick(e) {
        if (!this.pcdPointsMesh) return;
        
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        
        this.raycaster.setFromCamera(this.mouse, this.camera);
        
        // Define selection threshold (how close click must be to a point in 3D meters)
        this.raycaster.params.Points.threshold = 0.25; 
        
        const intersects = this.raycaster.intersectObject(this.pcdPointsMesh);
        
        if (intersects.length > 0) {
            const hitPoint = intersects[0].point;
            this.selectPoint(hitPoint);
        }
    }
    
    selectPoint(point) {
        // Show selection card
        this.card.classList.remove('hidden');
        
        if (this.pointA === null) {
            // First point
            this.pointA = point.clone();
            this.coordAEl.textContent = `X: ${this.pointA.x.toFixed(3)}, Y: ${this.pointA.y.toFixed(3)}, Z: ${this.pointA.z.toFixed(3)}`;
            
            // Place marker
            this.markerA = this.createMarker(this.pointA, 0xff0000); // Red sphere
            this.scene.add(this.markerA);
            
            this.coordBEl.textContent = '未选取';
            this.distanceEl.textContent = '-';
        } else if (this.pointB === null) {
            // Second point
            this.pointB = point.clone();
            this.coordBEl.textContent = `X: ${this.pointB.x.toFixed(3)}, Y: ${this.pointB.y.toFixed(3)}, Z: ${this.pointB.z.toFixed(3)}`;
            
            // Place marker
            this.markerB = this.createMarker(this.pointB, 0x00ff00); // Green sphere
            this.scene.add(this.markerB);
            
            // Calculate distance
            const dist = this.pointA.distanceTo(this.pointB);
            this.distanceEl.textContent = `${dist.toFixed(3)} m`;
            
            // Draw connection line
            this.drawLine(this.pointA, this.pointB);
        } else {
            // Both selected already, clear and start over (set A)
            this.clearSelection();
            this.selectPoint(point);
        }
    }
    
    createMarker(position, colorHex) {
        const geo = new THREE.SphereGeometry(0.12, 16, 16);
        const mat = new THREE.MeshLambertMaterial({ 
            color: colorHex,
            emissive: colorHex,
            emissiveIntensity: 0.3
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(position);
        return mesh;
    }
    
    drawLine(posA, posB) {
        const material = new THREE.LineBasicMaterial({ 
            color: 0x06b6d4, // Cyan
            linewidth: 2 // Note: linewidth > 1 usually ignored by WebGL implementations, but good to have
        });
        const points = [posA, posB];
        const geometry = new THREE.BufferGeometry().setFromPoints(points);
        this.line = new THREE.Line(geometry, material);
        this.scene.add(this.line);
    }
    
    clearSelection() {
        this.pointA = null;
        this.pointB = null;
        
        if (this.markerA) {
            this.scene.remove(this.markerA);
            this.markerA.geometry.dispose();
            this.markerA.material.dispose();
            this.markerA = null;
        }
        if (this.markerB) {
            this.scene.remove(this.markerB);
            this.markerB.geometry.dispose();
            this.markerB.material.dispose();
            this.markerB = null;
        }
        if (this.line) {
            this.scene.remove(this.line);
            this.line.geometry.dispose();
            this.line.material.dispose();
            this.line = null;
        }
        
        this.coordAEl.textContent = '未选取 (双击选取点)';
        this.coordBEl.textContent = '未选取';
        this.distanceEl.textContent = '-';
        this.card.classList.add('hidden');
    }
    
    resetCamera() {
        if (!this.pcdPointsMesh) {
            this.camera.position.set(0, -10, 5);
            this.camera.lookAt(0, 0, 0);
            if (this.controls) this.controls.target.set(0, 0, 0);
        } else {
            this.pcdPointsMesh.geometry.computeBoundingBox();
            const bbox = this.pcdPointsMesh.geometry.boundingBox;
            const center = new THREE.Vector3();
            bbox.getCenter(center);
            
            this.controls.target.copy(center);
            this.camera.position.set(center.x, center.y - 12, center.z + 6);
        }
        if (this.controls) this.controls.update();
    }
}

// Instantiate and bind to window object so it is globally available to app.js
window.addEventListener('DOMContentLoaded', () => {
    window.pcdViewer = new PCDViewer();
});
