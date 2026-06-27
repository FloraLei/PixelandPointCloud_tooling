// Application State
const state = {
    imageFolderPath: '',
    pcdFolderPath: '',
    images: [], // List of {name, path, has_pcd, pcd_path}
    currentImageIndex: -1,
    annotations: {}, // filename -> array of annotation items
    manualPcds: {},  // filename -> manual PCD path
    selectedBoxId: null,
    
    // Categories and Colors
    classes: ['轿车', '卡车', '公交车', '行人', '其它'],
    classColors: {
        '轿车': '#6366f1', // indigo
        '卡车': '#f59e0b', // amber
        '公交车': '#10b981', // emerald
        '行人': '#ec4899', // pink
        '其它': '#8b5cf6'  // purple
    },
    activeCategory: '轿车',
    
    // Canvas & Navigation State
    currentMode: 'draw', // 'draw' or 'pan'
    crosshairEnabled: true,
    scale: 1.0,
    panX: 0,
    panY: 0,
    
    // Drawing & Selection Interaction
    isDrawing: false,
    isPanning: false,
    isDraggingBox: false,
    isResizingBox: false,
    resizeHandle: null, // 'nw', 'ne', 'se', 'sw', etc.
    
    // Image Coordinates for active draw/drag
    startImgX: 0,
    startImgY: 0,
    currentImgX: 0,
    currentImgY: 0,
    dragStartImgX: 0,
    dragStartImgY: 0,
    boxOriginalCoords: null, // x, y, w, h cached
    
    // Fisheye Dewarp settings
    dewarpEnabled: false,
    dewarpType: 'cylindrical',
    cx: 0,
    cy: 0,
    radius: 1.0,
    fov: 1.0,
    strength: 0.5,
    zoom: 1.0,
    
    // Image element and dimensions
    imageLoaded: false,
    originalWidth: 0,
    originalHeight: 0,
    
    // PCD 3D Viewer State
    pcdPanelVisible: true
};

// Image Object
const imgElement = new Image();

// DOM Elements
const el = {
    imageFolderInput: document.getElementById('image-folder-input'),
    pcdFolderInput: document.getElementById('pcd-folder-input'),
    btnBrowseImage: document.getElementById('btn-browse-image'),
    btnBrowsePcd: document.getElementById('btn-browse-pcd'),
    loadFolderBtn: document.getElementById('load-folder-btn'),
    
    imageCount: document.getElementById('image-count'),
    imageSearch: document.getElementById('image-search'),
    imageListContainer: document.getElementById('image-list-container'),
    
    canvas: document.getElementById('annotation-canvas'),
    canvasViewport: document.getElementById('canvas-viewport'),
    loadingOverlay: document.getElementById('loading-overlay'),
    noImageOverlay: document.getElementById('no-image-overlay'),
    
    currentImageName: document.getElementById('current-image-name'),
    imageIndexBadge: document.getElementById('image-index-badge'),
    saveBtn: document.getElementById('save-btn'),
    exportYoloBtn: document.getElementById('export-yolo-btn'),
    
    toolDraw: document.getElementById('tool-draw'),
    toolPan: document.getElementById('tool-pan'),
    zoomInBtn: document.getElementById('zoom-in-btn'),
    zoomOutBtn: document.getElementById('zoom-out-btn'),
    zoomFitBtn: document.getElementById('zoom-fit-btn'),
    zoom100Btn: document.getElementById('zoom-100-btn'),
    toggleCrosshairBtn: document.getElementById('toggle-crosshair-btn'),
    
    categorySelectorContainer: document.getElementById('category-selector-container'),
    
    dewarpToggle: document.getElementById('dewarp-toggle'),
    dewarpControlsGroup: document.getElementById('dewarp-controls-group'),
    dewarpTypeSelect: document.getElementById('dewarp-type-select'),
    sliderCx: document.getElementById('slider-cx'),
    sliderCy: document.getElementById('slider-cy'),
    sliderRadius: document.getElementById('slider-radius'),
    sliderFov: document.getElementById('slider-fov'),
    sliderStrength: document.getElementById('slider-strength'),
    sliderZoom: document.getElementById('slider-zoom'),
    valCx: document.getElementById('val-cx'),
    valCy: document.getElementById('val-cy'),
    valRadius: document.getElementById('val-radius'),
    valFov: document.getElementById('val-fov'),
    valStrength: document.getElementById('val-strength'),
    valZoom: document.getElementById('val-zoom'),
    resetDewarpBtn: document.getElementById('reset-dewarp-btn'),
    groupRadius: document.getElementById('group-radius'),
    groupFov: document.getElementById('group-fov'),
    groupStrength: document.getElementById('group-strength'),
    groupZoom: document.getElementById('group-zoom'),
    
    boxListContainer: document.getElementById('box-list-container'),
    annotationCount: document.getElementById('annotation-count'),
    clearAnnotationsBtn: document.getElementById('clear-annotations-btn'),
    
    statusCoords: document.getElementById('status-coords'),
    statusResolution: document.getElementById('status-resolution'),
    statusScale: document.getElementById('status-scale'),
    
    // PCD 3D view DOM elements
    togglePcdPanelBtn: document.getElementById('toggle-pcd-panel-btn'),
    pane3d: document.getElementById('pane-3d'),
    pcdResetCameraBtn: document.getElementById('pcd-reset-camera-btn'),
    pcdClearSelectionBtn: document.getElementById('pcd-clear-selection-btn'),
    pcdManualSelectBtn: document.getElementById('pcd-manual-select-btn'),
    btnManualPcd: document.getElementById('btn-manual-pcd'),
    pcdPointSizeSlider: document.getElementById('pcd-point-size-slider'),
    pcdPointSizeVal: document.getElementById('pcd-point-size-val'),
    pcdColorModeSelect: document.getElementById('pcd-color-mode-select'),
    
    // File Browser Modal elements
    folderBrowserModal: document.getElementById('folder-browser-modal'),
    modalCloseBtn: document.getElementById('modal-close-btn'),
    modalCurrentPathVal: document.getElementById('modal-current-path-val'),
    modalBtnParent: document.getElementById('modal-btn-parent'),
    modalBtnHome: document.getElementById('modal-btn-home'),
    modalDirList: document.getElementById('modal-dir-list'),
    modalCancelBtn: document.getElementById('modal-cancel-btn'),
    modalConfirmBtn: document.getElementById('modal-confirm-btn')
};

// Canvas context
const ctx = el.canvas.getContext('2d');
const HANDLE_SIZE = 8; // Screen pixels size of resize handles

// Initialize the Application
function init() {
    setupEventListeners();
    renderCategorySelector();
    updateUIStates();
    
    // Auto-fill folder paths from local storage if available
    const savedImgFolder = localStorage.getItem('pixelref_image_folder');
    if (savedImgFolder) {
        el.imageFolderInput.value = savedImgFolder;
    }
    const savedPcdFolder = localStorage.getItem('pixelref_pcd_folder');
    if (savedPcdFolder) {
        el.pcdFolderInput.value = savedPcdFolder;
    }
}

// -------------------------------------------------------------
// Category Selector Renderer
// -------------------------------------------------------------
function renderCategorySelector() {
    el.categorySelectorContainer.innerHTML = '';
    state.classes.forEach(cls => {
        const color = state.classColors[cls];
        const btn = document.createElement('button');
        btn.className = `category-btn ${state.activeCategory === cls ? 'active' : ''}`;
        
        // CSS variables for customized styling based on category color
        if (state.activeCategory === cls) {
            btn.style.setProperty('--color-active-border', color);
            btn.style.setProperty('--color-active-bg', color + '1a'); // 10% opacity
            btn.style.setProperty('--color-active-shadow', color + '4d'); // 30% opacity
        }
        
        btn.innerHTML = `<span class="color-dot" style="background-color: ${color}"></span> ${cls}`;
        btn.addEventListener('click', () => {
            state.activeCategory = cls;
            renderCategorySelector();
        });
        el.categorySelectorContainer.appendChild(btn);
    });
}

// -------------------------------------------------------------
// Event Listeners Setup
// -------------------------------------------------------------
function setupEventListeners() {
    // Folder Loading
    el.loadFolderBtn.addEventListener('click', () => loadFolder(el.imageFolderInput.value, el.pcdFolderInput.value));
    el.imageFolderInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') loadFolder(el.imageFolderInput.value, el.pcdFolderInput.value);
    });
    el.pcdFolderInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') loadFolder(el.imageFolderInput.value, el.pcdFolderInput.value);
    });
    
    // Directory Browse Actions
    el.btnBrowseImage.addEventListener('click', () => openDirectoryBrowser(el.imageFolderInput, 'folder'));
    el.btnBrowsePcd.addEventListener('click', () => openDirectoryBrowser(el.pcdFolderInput, 'folder'));
    el.pcdManualSelectBtn.addEventListener('click', () => openDirectoryBrowser(null, 'file'));
    el.btnManualPcd.addEventListener('click', () => openDirectoryBrowser(null, 'file'));
    
    // Modal Event Listeners
    el.modalCloseBtn.addEventListener('click', closeDirectoryBrowser);
    el.modalCancelBtn.addEventListener('click', closeDirectoryBrowser);
    
    el.modalBtnParent.addEventListener('click', () => {
        const parentPath = el.modalBtnParent.dataset.parent;
        if (parentPath) {
            loadBrowserDirectory(parentPath);
        }
    });
    
    el.modalBtnHome.addEventListener('click', () => {
        loadBrowserDirectory('~');
    });
    
    el.modalConfirmBtn.addEventListener('click', () => {
        if (currentBrowseMode === 'file') {
            let finalPath = '';
            if (selectedModalFile) {
                finalPath = currentModalPath === '/' ? `/${selectedModalFile}` : `${currentModalPath}/${selectedModalFile}`;
            } else if (selectedModalDir) {
                // Double click behavior: navigate inside the folder instead of choosing it
                const newPath = currentModalPath === '/' ? `/${selectedModalDir}` : `${currentModalPath}/${selectedModalDir}`;
                loadBrowserDirectory(newPath);
                return;
            } else {
                alert("请先选择一个 .pcd 点云文件！");
                return;
            }
            
            // Assign manually to active image
            const activeImage = state.images[state.currentImageIndex];
            if (activeImage) {
                state.manualPcds[activeImage.name] = finalPath;
                activeImage.pcd_path = finalPath;
                activeImage.has_pcd = true;
                
                // Load into 3D viewer
                if (window.pcdViewer) {
                    const pcdUrl = `/api/pcd?path=${encodeURIComponent(finalPath)}`;
                    window.pcdViewer.loadPCD(pcdUrl);
                    document.getElementById('pcd-no-data').classList.add('hidden');
                }
                
                // Save annotations to automatically store this mapping
                saveAnnotations();
            }
            closeDirectoryBrowser();
            
        } else if (activeBrowseTargetInput) {
            let finalPath = currentModalPath;
            if (selectedModalDir) {
                finalPath = currentModalPath === '/' ? `/${selectedModalDir}` : `${currentModalPath}/${selectedModalDir}`;
            }
            activeBrowseTargetInput.value = finalPath;
            activeBrowseTargetInput.dispatchEvent(new Event('input'));
            closeDirectoryBrowser();
        }
    });
    
    // Close modal on overlay click
    el.folderBrowserModal.addEventListener('click', (e) => {
        if (e.target === el.folderBrowserModal) {
            closeDirectoryBrowser();
        }
    });
    
    // Image Search
    el.imageSearch.addEventListener('input', () => filterImageList());
    
    // Tools & Toolbar Actions
    el.toolDraw.addEventListener('click', () => setMode('draw'));
    el.toolPan.addEventListener('click', () => setMode('pan'));
    el.zoomInBtn.addEventListener('click', () => zoomAroundCenter(1.2));
    el.zoomOutBtn.addEventListener('click', () => zoomAroundCenter(1 / 1.2));
    el.zoomFitBtn.addEventListener('click', () => fitImageToViewport());
    el.zoom100Btn.addEventListener('click', () => setZoom100());
    
    el.toggleCrosshairBtn.addEventListener('click', () => {
        state.crosshairEnabled = !state.crosshairEnabled;
        el.toggleCrosshairBtn.classList.toggle('active', state.crosshairEnabled);
        redraw();
    });
    
    // Annotations Persistence
    el.saveBtn.addEventListener('click', () => saveAnnotations());
    el.exportYoloBtn.addEventListener('click', () => exportYolo());
    el.clearAnnotationsBtn.addEventListener('click', () => clearAllAnnotations());
    
    // Dewarp Settings Inputs
    el.dewarpToggle.addEventListener('change', (e) => {
        state.dewarpEnabled = e.target.checked;
        el.dewarpControlsGroup.classList.toggle('disabled', !state.dewarpEnabled);
        debouncedReloadImage();
    });
    
    el.dewarpTypeSelect.addEventListener('change', (e) => {
        state.dewarpType = e.target.value;
        toggleDewarpParameterGroups();
        debouncedReloadImage();
    });
    
    // Sliders
    const sliders = [
        { el: el.sliderCx, valEl: el.valCx, stateProp: 'cx' },
        { el: el.sliderCy, valEl: el.valCy, stateProp: 'cy' },
        { el: el.sliderRadius, valEl: el.valRadius, stateProp: 'radius' },
        { el: el.sliderFov, valEl: el.valFov, stateProp: 'fov' },
        { el: el.sliderStrength, valEl: el.valStrength, stateProp: 'strength' },
        { el: el.sliderZoom, valEl: el.valZoom, stateProp: 'zoom' }
    ];
    
    sliders.forEach(slider => {
        slider.el.addEventListener('input', (e) => {
            let val = parseFloat(e.target.value);
            state[slider.stateProp] = val;
            slider.valEl.textContent = val;
            debouncedReloadImage();
        });
    });
    
    el.resetDewarpBtn.addEventListener('click', () => {
        resetDewarpParameters();
        debouncedReloadImage();
    });
    
    // Window Resize
    window.addEventListener('resize', () => {
        if (state.imageLoaded) {
            fitImageToViewport();
        }
        if (window.pcdViewer) {
            window.pcdViewer.resize();
        }
    });
    
    // PCD 3D Interaction Button Events
    el.togglePcdPanelBtn.addEventListener('click', () => {
        state.pcdPanelVisible = !state.pcdPanelVisible;
        el.togglePcdPanelBtn.classList.toggle('active', state.pcdPanelVisible);
        el.pane3d.classList.toggle('hidden', !state.pcdPanelVisible);
        
        // Trigger resize on panels as screen width has changed
        setTimeout(() => {
            if (window.pcdViewer) {
                window.pcdViewer.resize();
            }
            if (state.imageLoaded) {
                fitImageToViewport();
            }
        }, 50);
    });
    
    el.pcdResetCameraBtn.addEventListener('click', () => {
        if (window.pcdViewer) {
            window.pcdViewer.resetCamera();
        }
    });
    
    el.pcdClearSelectionBtn.addEventListener('click', () => {
        if (window.pcdViewer) {
            window.pcdViewer.clearSelection();
        }
    });
    
    el.pcdPointSizeSlider.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        el.pcdPointSizeVal.textContent = val.toFixed(2);
        if (window.pcdViewer) {
            window.pcdViewer.setPointSize(val);
        }
    });
    
    el.pcdColorModeSelect.addEventListener('change', (e) => {
        if (window.pcdViewer) {
            window.pcdViewer.setColorMode(e.target.value);
        }
    });
    
    // Image Load Handler
    imgElement.onload = () => {
        state.imageLoaded = true;
        state.originalWidth = imgElement.naturalWidth;
        state.originalHeight = imgElement.naturalHeight;
        
        el.statusResolution.textContent = `${state.originalWidth} x ${state.originalHeight} px`;
        el.loadingOverlay.classList.add('hidden');
        
        // Match canvas dimensions to actual image size (for native coords)
        el.canvas.width = state.originalWidth;
        el.canvas.height = state.originalHeight;
        
        fitImageToViewport();
        
        // Resize 3D viewer as well to match viewport
        if (window.pcdViewer) {
            window.pcdViewer.resize();
        }
    };
    
    imgElement.onerror = () => {
        el.loadingOverlay.classList.add('hidden');
        alert("图片加载失败，请检查路径。");
    };
    
    // Canvas Mouse Interaction
    el.canvas.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mousemove', handleMouseMove); // Listen globally to handle out-of-bounds drags
    window.addEventListener('mouseup', handleMouseUp);
    el.canvas.addEventListener('wheel', handleWheel, { passive: false });
    
    // Keyboard Event Handling
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    
    // Block context menu on canvas for panning using right button
    el.canvas.addEventListener('contextmenu', e => e.preventDefault());
}

// -------------------------------------------------------------
// Image Dewarp UI Toggles
// -------------------------------------------------------------
function toggleDewarpParameterGroups() {
    if (state.dewarpType === 'cylindrical') {
        el.groupRadius.classList.remove('hidden');
        el.groupFov.classList.remove('hidden');
        el.groupStrength.classList.add('hidden');
        el.groupZoom.classList.add('hidden');
    } else {
        el.groupRadius.classList.add('hidden');
        el.groupFov.classList.add('hidden');
        el.groupStrength.classList.remove('hidden');
        el.groupZoom.classList.remove('hidden');
    }
}

function resetDewarpParameters() {
    state.cx = 0;
    state.cy = 0;
    state.radius = 1.0;
    state.fov = 1.0;
    state.strength = 0.5;
    state.zoom = 1.0;
    
    el.sliderCx.value = 0;
    el.sliderCy.value = 0;
    el.sliderRadius.value = 1.0;
    el.sliderFov.value = 1.0;
    el.sliderStrength.value = 0.5;
    el.sliderZoom.value = 1.0;
    
    el.valCx.textContent = 0;
    el.valCy.textContent = 0;
    el.valRadius.textContent = 1.0;
    el.valFov.textContent = 1.0;
    el.valStrength.textContent = 0.5;
    el.valZoom.textContent = 1.0;
}

// Debouncing reload requests to prevent backend hammering
let dewarpTimeout = null;
function debouncedReloadImage() {
    if (state.currentImageIndex === -1) return;
    
    el.loadingOverlay.classList.remove('hidden');
    
    if (dewarpTimeout) clearTimeout(dewarpTimeout);
    dewarpTimeout = setTimeout(() => {
        loadImage(state.images[state.currentImageIndex].path);
    }, 150);
}

// -------------------------------------------------------------
// Backend API Requests
// -------------------------------------------------------------
// -------------------------------------------------------------
// Web Directory Browser Modal Logic
// -------------------------------------------------------------
let activeBrowseTargetInput = null;
let currentModalPath = '';
let selectedModalDir = '';
let selectedModalFile = '';
let currentBrowseMode = 'folder'; // 'folder' or 'file'

async function openDirectoryBrowser(targetInputEl, mode = 'folder') {
    activeBrowseTargetInput = targetInputEl;
    currentBrowseMode = mode;
    el.folderBrowserModal.classList.remove('hidden');
    
    // Start browsing path: target input value, state directories, or default '~'
    let initialPath = '';
    if (targetInputEl) {
        initialPath = targetInputEl.value.trim();
    } else {
        // Fallback for manual PCD selection
        initialPath = state.pcdFolderPath || state.imageFolderPath || '~';
    }
    
    await loadBrowserDirectory(initialPath);
}

async function loadBrowserDirectory(path) {
    try {
        const res = await fetch(`/api/browse-dir?path=${encodeURIComponent(path)}`);
        if (!res.ok) throw new Error("无法读取目录");
        const data = await res.json();
        
        currentModalPath = data.current_path;
        el.modalCurrentPathVal.textContent = currentModalPath;
        selectedModalDir = ''; // Clear selections
        selectedModalFile = '';
        
        // Render directory list
        el.modalDirList.innerHTML = '';
        
        // Render folders first
        data.subdirs.forEach(dir => {
            const li = document.createElement('li');
            li.innerHTML = `<i class="fa-solid fa-folder"></i> <span>${dir}</span>`;
            
            // Double click to enter folder
            li.addEventListener('dblclick', () => {
                const newPath = currentModalPath === '/' ? `/${dir}` : `${currentModalPath}/${dir}`;
                loadBrowserDirectory(newPath);
            });
            
            // Single click to select folder
            li.addEventListener('click', () => {
                const items = el.modalDirList.querySelectorAll('li');
                items.forEach(item => item.classList.remove('selected'));
                li.classList.add('selected');
                selectedModalDir = dir;
                selectedModalFile = '';
            });
            
            el.modalDirList.appendChild(li);
        });
        
        // Render PCD files if in file mode
        if (currentBrowseMode === 'file' && data.pcd_files) {
            data.pcd_files.forEach(file => {
                const li = document.createElement('li');
                li.className = 'file-item';
                li.innerHTML = `<i class="fa-solid fa-cloud"></i> <span>${file}</span>`;
                
                // Single click to select file
                li.addEventListener('click', () => {
                    const items = el.modalDirList.querySelectorAll('li');
                    items.forEach(item => item.classList.remove('selected'));
                    li.classList.add('selected');
                    selectedModalFile = file;
                    selectedModalDir = '';
                });
                
                // Double click to choose file immediately
                li.addEventListener('dblclick', () => {
                    selectedModalFile = file;
                    selectedModalDir = '';
                    el.modalConfirmBtn.click();
                });
                
                el.modalDirList.appendChild(li);
            });
        }
        
        if (data.subdirs.length === 0 && (!data.pcd_files || data.pcd_files.length === 0)) {
            el.modalDirList.innerHTML = '<li class="empty-list-placeholder">当前目录没有子文件夹或 PCD 文件</li>';
        }
        
        // Disable parent button if at root
        el.modalBtnParent.disabled = !data.parent_path;
        // Store parent path in dataset
        el.modalBtnParent.dataset.parent = data.parent_path || '';
        
    } catch (err) {
        alert("读取目录失败: " + err.message);
    }
}

function closeDirectoryBrowser() {
    el.folderBrowserModal.classList.add('hidden');
    activeBrowseTargetInput = null;
}

// -------------------------------------------------------------
// Backend API Requests
// -------------------------------------------------------------
async function loadFolder(imagePath, pcdPath = "") {
    if (!imagePath.trim()) return;
    try {
        let url = `/api/images?image_folder=${encodeURIComponent(imagePath)}`;
        if (pcdPath.trim()) {
            url += `&pcd_folder=${encodeURIComponent(pcdPath)}`;
        }
        
        const res = await fetch(url);
        if (!res.ok) {
            const err = await res.json();
            throw new Error(err.detail || "加载文件夹失败");
        }
        const data = await res.json();
        
        state.imageFolderPath = imagePath;
        state.pcdFolderPath = pcdPath;
        state.images = data.images;
        
        localStorage.setItem('pixelref_image_folder', imagePath);
        localStorage.setItem('pixelref_pcd_folder', pcdPath);
        
        // Load annotations (saved inside the image folder)
        await loadAnnotations();
        
        renderImageList();
        
        if (state.images.length > 0) {
            selectImage(0);
        } else {
            clearWorkspace();
            alert("该图像文件夹中未发现支持格式的图片文件。");
        }
    } catch (err) {
        alert(err.message);
    }
}

async function loadAnnotations() {
    if (!state.imageFolderPath) return;
    try {
        const res = await fetch(`/api/annotations?folder=${encodeURIComponent(state.imageFolderPath)}`);
        if (res.ok) {
            const data = await res.json();
            state.annotations = data.annotations || {};
            state.manualPcds = data.manual_pcds || {};
        }
    } catch (err) {
        console.error("加载标注失败", err);
    }
}

async function saveAnnotations() {
    if (!state.imageFolderPath) return;
    try {
        const res = await fetch('/api/annotations', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                folder: state.imageFolderPath,
                annotations: state.annotations,
                manual_pcds: state.manualPcds
            })
        });
        if (!res.ok) throw new Error("保存失败");
        const data = await res.json();
        
        // Highlight in image list
        renderImageList();
        
        // Simple visual feedback
        const saveIndicator = document.createElement('div');
        saveIndicator.style.cssText = 'position:fixed;top:80px;left:50%;transform:translateX(-50%);background:rgba(16,185,129,0.9);color:white;padding:10px 24px;border-radius:30px;z-index:9999;box-shadow:0 4px 12px rgba(0,0,0,0.3);font-family:sans-serif;font-weight:600;font-size:13px;pointer-events:none;transition:opacity 0.3s;';
        saveIndicator.innerHTML = '<i class="fa-solid fa-circle-check"></i> 标注保存成功！';
        document.body.appendChild(saveIndicator);
        setTimeout(() => {
            saveIndicator.style.opacity = 0;
            setTimeout(() => saveIndicator.remove(), 300);
        }, 1200);
        
    } catch (err) {
        alert("保存标注出错: " + err.message);
    }
}

async function exportYolo() {
    if (!state.imageFolderPath) return;
    try {
        // Save current annotations first
        await saveAnnotations();
        
        const res = await fetch('/api/export/yolo', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                folder: state.imageFolderPath,
                annotations: state.annotations,
                classes: state.classes
            })
        });
        if (!res.ok) throw new Error("导出失败");
        const data = await res.json();
        alert(data.message);
    } catch (err) {
        alert("导出 YOLO 标签出错: " + err.message);
    }
}

// -------------------------------------------------------------
// Image Loader and Selector
// -------------------------------------------------------------
function selectImage(index) {
    if (index < 0 || index >= state.images.length) return;
    
    // Save current index
    state.currentImageIndex = index;
    state.selectedBoxId = null;
    
    const activeImage = state.images[index];
    el.currentImageName.textContent = activeImage.name;
    el.imageIndexBadge.textContent = `${index + 1} / ${state.images.length}`;
    
    // Highlight list item
    const items = el.imageListContainer.querySelectorAll('li');
    items.forEach((item, i) => {
        item.classList.toggle('active', i === index);
    });
    
    // Reveal Canvas Viewport
    el.noImageOverlay.classList.add('hidden');
    el.loadingOverlay.classList.remove('hidden');
    
    loadImage(activeImage.path);
    
    // Load associated PCD point cloud if available
    if (state.manualPcds && state.manualPcds[activeImage.name]) {
        activeImage.has_pcd = true;
        activeImage.pcd_path = state.manualPcds[activeImage.name];
    }
    
    if (window.pcdViewer) {
        if (activeImage.has_pcd) {
            const pcdUrl = `/api/pcd?path=${encodeURIComponent(activeImage.pcd_path)}`;
            window.pcdViewer.loadPCD(pcdUrl);
        } else {
            window.pcdViewer.showNoData();
        }
    }
}

function loadImage(imagePath) {
    let url = `/api/image?path=${encodeURIComponent(imagePath)}`;
    if (state.dewarpEnabled) {
        url += `&dewarp=true&dewarp_type=${state.dewarpType}&cx_offset=${state.cx}&cy_offset=${state.cy}&radius=${state.radius}&fov_scale=${state.fov}&strength=${state.strength}&zoom=${state.zoom}`;
    }
    // Prevent browser cache
    url += `&t=${Date.now()}`;
    
    state.imageLoaded = false;
    imgElement.src = url;
}

function clearWorkspace() {
    state.currentImageIndex = -1;
    state.selectedBoxId = null;
    state.imageLoaded = false;
    el.currentImageName.textContent = '未选择图片';
    el.imageIndexBadge.textContent = '0 / 0';
    el.noImageOverlay.classList.remove('hidden');
    el.loadingOverlay.classList.add('hidden');
    ctx.clearRect(0, 0, el.canvas.width, el.canvas.height);
    renderBoxList();
    updateUIStates();
    
    if (window.pcdViewer) {
        window.pcdViewer.showNoData();
    }
}

// -------------------------------------------------------------
// Image Filtering & Rendering List
// -------------------------------------------------------------
function renderImageList() {
    el.imageListContainer.innerHTML = '';
    const filter = el.imageSearch.value.toLowerCase().trim();
    
    let count = 0;
    state.images.forEach((img, idx) => {
        if (filter && !img.name.toLowerCase().includes(filter)) return;
        
        count++;
        const li = document.createElement('li');
        li.textContent = img.name;
        li.classList.toggle('active', idx === state.currentImageIndex);
        
        // Show indicator if image has saved annotations
        const hasAnnos = state.annotations[img.name] && state.annotations[img.name].length > 0;
        li.classList.toggle('annotated', hasAnnos);
        
        li.addEventListener('click', () => selectImage(idx));
        el.imageListContainer.appendChild(li);
    });
    
    el.imageCount.textContent = count;
    if (count === 0) {
        el.imageListContainer.innerHTML = '<li class="empty-list-placeholder">未搜到匹配的图片</li>';
    }
}

function filterImageList() {
    renderImageList();
}

// -------------------------------------------------------------
// Coordinate Transformations (Viewport to Original Image)
// -------------------------------------------------------------
function toImgCoords(screenX, screenY) {
    const rect = el.canvasViewport.getBoundingClientRect();
    const mx = screenX - rect.left;
    const my = screenY - rect.top;
    return {
        x: (mx - state.panX) / state.scale,
        y: (my - state.panY) / state.scale
    };
}

function toScreenCoords(imgX, imgY) {
    return {
        x: imgX * state.scale + state.panX,
        y: imgY * state.scale + state.panY
    };
}

// -------------------------------------------------------------
// Zoom, Pan & Fit Engine
// -------------------------------------------------------------
function fitImageToViewport() {
    if (!state.imageLoaded) return;
    
    const viewportRect = el.canvasViewport.getBoundingClientRect();
    const vw = viewportRect.width;
    const vh = viewportRect.height;
    
    const scaleX = (vw - 40) / state.originalWidth;
    const scaleY = (vh - 40) / state.originalHeight;
    state.scale = Math.min(scaleX, scaleY, 2.5); // Cap max fit scale to 2.5x
    
    state.panX = (vw - state.originalWidth * state.scale) / 2;
    state.panY = (vh - state.originalHeight * state.scale) / 2;
    
    applyTransform();
    redraw();
}

function setZoom100() {
    if (!state.imageLoaded) return;
    const viewportRect = el.canvasViewport.getBoundingClientRect();
    state.scale = 1.0;
    state.panX = (viewportRect.width - state.originalWidth) / 2;
    state.panY = (viewportRect.height - state.originalHeight) / 2;
    applyTransform();
    redraw();
}

function zoomAroundCenter(factor) {
    if (!state.imageLoaded) return;
    const rect = el.canvasViewport.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    zoom(cx, cy, factor);
}

function zoom(pivotX, pivotY, factor) {
    const oldScale = state.scale;
    let newScale = state.scale * factor;
    
    // Bounds check scale
    newScale = Math.max(0.1, Math.min(newScale, 20.0));
    
    // Pivot coordinates in image space
    const imgX = (pivotX - state.panX) / oldScale;
    const imgY = (pivotY - state.panY) / oldScale;
    
    state.scale = newScale;
    state.panX = pivotX - imgX * newScale;
    state.panY = pivotY - imgY * newScale;
    
    applyTransform();
    redraw();
}

function applyTransform() {
    el.canvas.style.width = `${state.originalWidth * state.scale}px`;
    el.canvas.style.height = `${state.originalHeight * state.scale}px`;
    el.canvas.style.left = `${state.panX}px`;
    el.canvas.style.top = `${state.panY}px`;
    
    el.statusScale.textContent = `${Math.round(state.scale * 100)}%`;
}

// -------------------------------------------------------------
// Interactive Drawing Canvas Logic
// -------------------------------------------------------------
function handleMouseDown(e) {
    if (!state.imageLoaded) return;
    
    const isRightBtn = e.button === 2;
    const isMiddleBtn = e.button === 1;
    const isSpacePan = state.spacePressed;
    
    // Pan trigger conditions
    if (state.currentMode === 'pan' || isRightBtn || isMiddleBtn || isSpacePan) {
        state.isPanning = true;
        state.dragStartImgX = e.clientX;
        state.dragStartImgY = e.clientY;
        el.canvas.style.cursor = 'grabbing';
        e.preventDefault();
        return;
    }
    
    // Left-click interaction (Select/Draw/Resize)
    if (e.button === 0 && state.currentMode === 'draw') {
        const { x, y } = toImgCoords(e.clientX, e.clientY);
        
        // 1. Check if we are clicking a resize handle of the CURRENT SELECTED BOX
        if (state.selectedBoxId) {
            const handle = getClickedHandle(x, y);
            if (handle) {
                state.isResizingBox = true;
                state.resizeHandle = handle;
                state.dragStartImgX = x;
                state.dragStartImgY = y;
                
                // Cache original coordinates
                const curImageName = state.images[state.currentImageIndex].name;
                const box = state.annotations[curImageName].find(b => b.id === state.selectedBoxId);
                state.boxOriginalCoords = [...box.box]; // [x,y,w,h]
                return;
            }
        }
        
        // 2. Check if clicking inside another box to select/drag it
        const clickedBox = getBoxAtCoords(x, y);
        if (clickedBox) {
            state.selectedBoxId = clickedBox.id;
            state.isDraggingBox = true;
            state.dragStartImgX = x;
            state.dragStartImgY = y;
            state.boxOriginalCoords = [...clickedBox.box];
            
            renderBoxList();
            redraw();
            return;
        }
        
        // 3. Otherwise, initiate drawing a new box
        state.isDrawing = true;
        state.selectedBoxId = null; // deselect
        state.startImgX = x;
        state.startImgY = y;
        state.currentImgX = x;
        state.currentImgY = y;
        
        renderBoxList();
        redraw();
    }
}

function handleMouseMove(e) {
    if (!state.imageLoaded) return;
    
    // 1. Panning interaction
    if (state.isPanning) {
        const dx = e.clientX - state.dragStartImgX;
        const dy = e.clientY - state.dragStartImgY;
        
        state.panX += dx;
        state.panY += dy;
        
        state.dragStartImgX = e.clientX;
        state.dragStartImgY = e.clientY;
        
        applyTransform();
        redraw();
        return;
    }
    
    const { x: imgX, y: imgY } = toImgCoords(e.clientX, e.clientY);
    
    // Update coordinates in status bar
    const roundedX = Math.round(imgX);
    const roundedY = Math.round(imgY);
    
    if (roundedX >= 0 && roundedX <= state.originalWidth && roundedY >= 0 && roundedY <= state.originalHeight) {
        el.statusCoords.textContent = `X: ${roundedX}, Y: ${roundedY}`;
    } else {
        el.statusCoords.textContent = `X: -, Y: -`;
    }
    
    const curImageName = state.images[state.currentImageIndex].name;
    
    // 2. Drawing interaction
    if (state.isDrawing) {
        // Clamp to image dimensions
        state.currentImgX = Math.max(0, Math.min(imgX, state.originalWidth));
        state.currentImgY = Math.max(0, Math.min(imgY, state.originalHeight));
        redraw();
        return;
    }
    
    // 3. Resizing interaction
    if (state.isResizingBox && state.selectedBoxId) {
        const boxes = state.annotations[curImageName];
        const boxObj = boxes.find(b => b.id === state.selectedBoxId);
        
        const dx = imgX - state.dragStartImgX;
        const dy = imgY - state.dragStartImgY;
        
        let [ox, oy, ow, oh] = state.boxOriginalCoords;
        let nx = ox, ny = oy, nw = ow, nh = oh;
        
        switch (state.resizeHandle) {
            case 'nw':
                nx = ox + dx; ny = oy + dy; nw = ow - dx; nh = oh - dy;
                break;
            case 'ne':
                ny = oy + dy; nw = ow + dx; nh = oh - dy;
                break;
            case 'se':
                nw = ow + dx; nh = oh + dy;
                break;
            case 'sw':
                nx = ox + dx; nw = ow - dx; nh = oh + dy;
                break;
            case 'n':
                ny = oy + dy; nh = oh - dy;
                break;
            case 's':
                nh = oh + dy;
                break;
            case 'e':
                nw = ow + dx;
                break;
            case 'w':
                nx = ox + dx; nw = ow - dx;
                break;
        }
        
        // Prevent negative dimensions by enforcing min 5px size
        if (nw < 5) {
            if (state.resizeHandle.includes('w')) nx = ox + ow - 5;
            nw = 5;
        }
        if (nh < 5) {
            if (state.resizeHandle.includes('n')) ny = oy + oh - 5;
            nh = 5;
        }
        
        // Clamp to image bounds
        nx = Math.max(0, Math.min(nx, state.originalWidth));
        ny = Math.max(0, Math.min(ny, state.originalHeight));
        if (nx + nw > state.originalWidth) nw = state.originalWidth - nx;
        if (ny + nh > state.originalHeight) nh = state.originalHeight - ny;
        
        boxObj.box = [nx, ny, nw, nh];
        
        redraw();
        renderBoxList();
        return;
    }
    
    // 4. Dragging/Moving Box
    if (state.isDraggingBox && state.selectedBoxId) {
        const boxes = state.annotations[curImageName];
        const boxObj = boxes.find(b => b.id === state.selectedBoxId);
        
        const dx = imgX - state.dragStartImgX;
        const dy = imgY - state.dragStartImgY;
        
        let [ox, oy, ow, oh] = state.boxOriginalCoords;
        let nx = ox + dx;
        let ny = oy + dy;
        
        // Clamp bounds
        nx = Math.max(0, Math.min(nx, state.originalWidth - ow));
        ny = Math.max(0, Math.min(ny, state.originalHeight - oh));
        
        boxObj.box = [nx, ny, ow, oh];
        
        redraw();
        renderBoxList();
        return;
    }
    
    // 5. Normal hover check to update cursors
    if (state.currentMode === 'draw') {
        const handle = getClickedHandle(imgX, imgY);
        if (handle) {
            el.canvas.style.cursor = getCursorStyleForHandle(handle);
        } else if (getBoxAtCoords(imgX, imgY)) {
            el.canvas.style.cursor = 'move';
        } else {
            el.canvas.style.cursor = 'crosshair';
        }
        
        // Optional crosshair redraw if enabled
        if (state.crosshairEnabled) {
            redraw();
            drawCrosshair(e.clientX, e.clientY);
        }
    }
}

function handleMouseUp(e) {
    if (state.isPanning) {
        state.isPanning = false;
        el.canvas.style.cursor = state.currentMode === 'pan' ? 'grab' : 'crosshair';
        return;
    }
    
    if (state.isDrawing) {
        state.isDrawing = false;
        
        const x1 = Math.min(state.startImgX, state.currentImgX);
        const y1 = Math.min(state.startImgY, state.currentImgY);
        const w = Math.abs(state.currentImgX - state.startImgX);
        const h = Math.abs(state.currentImgY - state.startImgY);
        
        // Avoid micro-drawings (accidental clicks)
        if (w > 4 && h > 4) {
            const curImageName = state.images[state.currentImageIndex].name;
            if (!state.annotations[curImageName]) {
                state.annotations[curImageName] = [];
            }
            
            const newBoxId = 'box_' + Date.now() + '_' + Math.floor(Math.random()*1000);
            state.annotations[curImageName].push({
                id: newBoxId,
                box: [x1, y1, w, h],
                category: state.activeCategory,
                image_width: state.originalWidth,
                image_height: state.originalHeight
            });
            
            // Select the newly drawn box
            state.selectedBoxId = newBoxId;
            
            // Auto save
            saveAnnotations();
        }
        
        redraw();
        renderBoxList();
        updateUIStates();
        return;
    }
    
    if (state.isResizingBox || state.isDraggingBox) {
        state.isResizingBox = false;
        state.isDraggingBox = false;
        state.resizeHandle = null;
        state.boxOriginalCoords = null;
        
        // Auto save modifications
        saveAnnotations();
        redraw();
        return;
    }
}

function handleWheel(e) {
    if (!state.imageLoaded) return;
    e.preventDefault();
    
    // Zoom factor based on wheel direction
    const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
    
    // Zoom around cursor coordinates
    zoom(e.clientX, e.clientY, factor);
}

// -------------------------------------------------------------
// Interactive Handles Helper Logic
// -------------------------------------------------------------
function getBoxAtCoords(x, y) {
    if (state.currentImageIndex === -1) return null;
    const curImageName = state.images[state.currentImageIndex].name;
    const boxes = state.annotations[curImageName];
    if (!boxes) return null;
    
    // Loop backwards to select topmost/newest boxes first
    for (let i = boxes.length - 1; i >= 0; i--) {
        const [bx, by, bw, bh] = boxes[i].box;
        if (x >= bx && x <= bx + bw && y >= by && y <= by + bh) {
            return boxes[i];
        }
    }
    return null;
}

function getClickedHandle(x, y) {
    if (!state.selectedBoxId) return null;
    const curImageName = state.images[state.currentImageIndex].name;
    const box = state.annotations[curImageName].find(b => b.id === state.selectedBoxId);
    if (!box) return null;
    
    const [bx, by, bw, bh] = box.box;
    const tolerance = HANDLE_SIZE / state.scale; // Scale tolerance to match screen size
    
    // Handle coordinates map
    const handles = {
        nw: { x: bx, y: by },
        ne: { x: bx + bw, y: by },
        se: { x: bx + bw, y: by + bh },
        sw: { x: bx, y: by + bh },
        n:  { x: bx + bw/2, y: by },
        s:  { x: bx + bw/2, y: by + bh },
        e:  { x: bx + bw, y: by + bh/2 },
        w:  { x: bx, y: by + bh/2 }
    };
    
    for (const [name, h] of Object.entries(handles)) {
        const dx = Math.abs(x - h.x);
        const dy = Math.abs(y - h.y);
        
        // Edge handles only match linear coordinates, corner handles match radial distance
        if (['n', 's'].includes(name)) {
            if (dy <= tolerance && x >= bx && x <= bx + bw) return name;
        } else if (['e', 'w'].includes(name)) {
            if (dx <= tolerance && y >= by && y <= by + bh) return name;
        } else {
            if (dx <= tolerance && dy <= tolerance) return name;
        }
    }
    
    return null;
}

function getCursorStyleForHandle(handle) {
    switch (handle) {
        case 'n': case 's': return 'ns-resize';
        case 'e': case 'w': return 'ew-resize';
        case 'nw': case 'se': return 'nwse-resize';
        case 'ne': case 'sw': return 'nesw-resize';
        default: return 'crosshair';
    }
}

// -------------------------------------------------------------
// Canvas Redraw Engine
// -------------------------------------------------------------
function redraw() {
    if (!state.imageLoaded) return;
    
    // Clear canvas
    ctx.clearRect(0, 0, el.canvas.width, el.canvas.height);
    
    // Draw background image
    ctx.drawImage(imgElement, 0, 0);
    
    const curImageName = state.images[state.currentImageIndex].name;
    const boxes = state.annotations[curImageName] || [];
    
    // 1. Draw existing boxes
    boxes.forEach(box => {
        const isSelected = box.id === state.selectedBoxId;
        drawBox(box, isSelected);
    });
    
    // 2. Draw active temporary drawing box
    if (state.isDrawing) {
        const x = Math.min(state.startImgX, state.currentImgX);
        const y = Math.min(state.startImgY, state.currentImgY);
        const w = Math.abs(state.currentImgX - state.startImgX);
        const h = Math.abs(state.currentImgY - state.startImgY);
        
        const color = state.classColors[state.activeCategory];
        
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1, 2 / state.scale);
        ctx.setLineDash([4 / state.scale, 2 / state.scale]); // Dashed line for drawing
        ctx.strokeRect(x, y, w, h);
        ctx.setLineDash([]);
        
        // Show dimension label on drawing box
        drawDimensionLabel(x, y, w, h, color, state.activeCategory);
    }
}

function drawBox(box, isSelected) {
    const [x, y, w, h] = box.box;
    const color = state.classColors[box.category] || '#ffffff';
    const scaleWidth = Math.max(1, (isSelected ? 3 : 2) / state.scale);
    
    // Outer box stroke
    ctx.strokeStyle = color;
    ctx.lineWidth = scaleWidth;
    ctx.strokeRect(x, y, w, h);
    
    // Semi-transparent box fill
    ctx.fillStyle = isSelected ? color + '22' : color + '0a'; // 13% vs 4% opacity
    ctx.fillRect(x, y, w, h);
    
    // Render Dimension Badge
    drawDimensionLabel(x, y, w, h, color, box.category, isSelected);
    
    // Draw corners/edges resize handles if selected
    if (isSelected) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5 / state.scale;
        
        const handles = [
            { x: x, y: y }, // nw
            { x: x + w, y: y }, // ne
            { x: x + w, y: y + h }, // se
            { x: x, y: y + h }, // sw
            { x: x + w/2, y: y }, // n
            { x: x + w/2, y: y + h }, // s
            { x: x + w, y: y + h/2 }, // e
            { x: x, y: y + h/2 } // w
        ];
        
        const size = HANDLE_SIZE / state.scale; // Scale handle size
        
        handles.forEach(h => {
            ctx.beginPath();
            ctx.arc(h.x, h.y, size / 2, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        });
    }
}

function drawDimensionLabel(x, y, w, h, color, category, isSelected = false) {
    const text = `${category} | ${Math.round(w)} x ${Math.round(h)} px`;
    
    ctx.font = `${Math.max(10, 11 / state.scale)}px var(--font-heading), sans-serif`;
    const metrics = ctx.measureText(text);
    const labelHeight = Math.max(16, 18 / state.scale);
    const labelWidth = metrics.width + 12 / state.scale;
    
    // Put label above the box; if too close to top, put it inside the box at the top
    let labelY = y - labelHeight;
    if (labelY < 0) {
        labelY = y;
    }
    
    // Label Background
    ctx.fillStyle = color;
    ctx.fillRect(x, labelY, labelWidth, labelHeight);
    
    // Label Text
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + 6 / state.scale, labelY + labelHeight / 2);
}

function drawCrosshair(clientX, clientY) {
    const rect = el.canvasViewport.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    
    // Draw guide lines on top using viewport overlay drawing method
    // Note: since drawing is local to the canvas, we can paint guides directly on the canvas using image coordinates.
    const { x: imgX, y: imgY } = toImgCoords(clientX, clientY);
    
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1 / state.scale;
    ctx.setLineDash([5 / state.scale, 5 / state.scale]);
    
    // Vertical line
    ctx.beginPath();
    ctx.moveTo(imgX, 0);
    ctx.lineTo(imgX, state.originalHeight);
    ctx.stroke();
    
    // Horizontal line
    ctx.beginPath();
    ctx.moveTo(0, imgY);
    ctx.lineTo(state.originalWidth, imgY);
    ctx.stroke();
    
    ctx.restore();
}

// -------------------------------------------------------------
// Sidebar Annotations List
// -------------------------------------------------------------
function renderBoxList() {
    el.boxListContainer.innerHTML = '';
    
    if (state.currentImageIndex === -1) {
        el.boxListContainer.innerHTML = '<li class="empty-list-placeholder">未选择图片</li>';
        el.annotationCount.textContent = '0';
        return;
    }
    
    const curImageName = state.images[state.currentImageIndex].name;
    const boxes = state.annotations[curImageName] || [];
    
    el.annotationCount.textContent = boxes.length;
    
    if (boxes.length === 0) {
        el.boxListContainer.innerHTML = '<li class="empty-list-placeholder">当前图片暂无标注</li>';
        el.clearAnnotationsBtn.classList.add('hidden');
        return;
    }
    
    el.clearAnnotationsBtn.classList.remove('hidden');
    
    boxes.forEach(box => {
        const isSelected = box.id === state.selectedBoxId;
        const li = document.createElement('li');
        li.className = isSelected ? 'selected' : '';
        
        const [x, y, w, h] = box.box;
        const color = state.classColors[box.category] || '#ffffff';
        
        li.innerHTML = `
            <div class="box-list-row-1">
                <span class="box-label-badge" style="background-color: ${color}">${box.category}</span>
                <button class="btn-delete-box" title="删除当前标注"><i class="fa-solid fa-trash"></i></button>
            </div>
            <div class="box-list-row-1" style="margin-top: 4px;">
                <div class="box-dims">
                    ${Math.round(w)} x ${Math.round(h)} <span class="px-unit">px</span>
                </div>
                <div class="box-coords">
                    (${Math.round(x)}, ${Math.round(y)})
                </div>
            </div>
        `;
        
        // Select box on click list item
        li.addEventListener('click', (e) => {
            if (e.target.closest('.btn-delete-box')) return; // handled separately
            state.selectedBoxId = box.id;
            renderBoxList();
            redraw();
        });
        
        // Delete box handler
        const delBtn = li.querySelector('.btn-delete-box');
        delBtn.addEventListener('click', () => {
            deleteBox(box.id);
        });
        
        el.boxListContainer.appendChild(li);
    });
}

function deleteBox(boxId) {
    if (state.currentImageIndex === -1) return;
    const curImageName = state.images[state.currentImageIndex].name;
    let boxes = state.annotations[curImageName] || [];
    
    state.annotations[curImageName] = boxes.filter(b => b.id !== boxId);
    if (state.selectedBoxId === boxId) {
        state.selectedBoxId = null;
    }
    
    saveAnnotations();
    redraw();
    renderBoxList();
    updateUIStates();
}

function clearAllAnnotations() {
    if (state.currentImageIndex === -1) return;
    if (!confirm("确定要清空当前图片的所有标注吗？")) return;
    
    const curImageName = state.images[state.currentImageIndex].name;
    state.annotations[curImageName] = [];
    state.selectedBoxId = null;
    
    saveAnnotations();
    redraw();
    renderBoxList();
    updateUIStates();
}

// -------------------------------------------------------------
// Hotkey & Keyboard Controls
// -------------------------------------------------------------
function handleKeyDown(e) {
    const activeEl = document.activeElement;
    // Don't trigger shortcuts if user is typing in folder input or search field
    if (activeEl.tagName === 'INPUT' && activeEl.type === 'text') {
        return;
    }
    
    switch (e.key.toLowerCase()) {
        case 'w': // Draw Mode
            setMode('draw');
            break;
        case 'v': // Pan Mode
            setMode('pan');
            break;
        case ' ': // Space pan toggle hold
            if (!state.spacePressed) {
                state.spacePressed = true;
                el.canvas.style.cursor = 'grab';
            }
            break;
        case 'f': // Zoom to fit
            fitImageToViewport();
            break;
        case 'delete':
        case 'backspace': // Delete selected box
            if (state.selectedBoxId) {
                deleteBox(state.selectedBoxId);
            }
            break;
        case 'escape': // Deselect
            if (state.selectedBoxId) {
                state.selectedBoxId = null;
                redraw();
                renderBoxList();
            }
            break;
        case 'a':
        case 'arrowleft': // Prev image
            if (state.images.length > 0) {
                let prevIdx = state.currentImageIndex - 1;
                if (prevIdx < 0) prevIdx = state.images.length - 1; // loop
                selectImage(prevIdx);
            }
            break;
        case 'd':
        case 'arrowright': // Next image
            if (state.images.length > 0) {
                let nextIdx = state.currentImageIndex + 1;
                if (nextIdx >= state.images.length) nextIdx = 0; // loop
                selectImage(nextIdx);
            }
            break;
        case 's': // Ctrl+S to save annotations
            if (e.ctrlKey) {
                e.preventDefault();
                saveAnnotations();
            }
            break;
    }
}

function handleKeyUp(e) {
    if (e.key === ' ') {
        state.spacePressed = false;
        el.canvas.style.cursor = state.currentMode === 'pan' ? 'grab' : 'crosshair';
    }
}

function setMode(mode) {
    state.currentMode = mode;
    el.toolDraw.classList.toggle('active', mode === 'draw');
    el.toolPan.classList.toggle('active', mode === 'pan');
    
    el.canvas.style.cursor = mode === 'pan' ? 'grab' : 'crosshair';
}

function updateUIStates() {
    const hasImage = state.currentImageIndex !== -1;
    
    // Toggle action button states
    el.saveBtn.disabled = !hasImage;
    el.exportYoloBtn.disabled = !hasImage;
}

// Run app init
window.addEventListener('DOMContentLoaded', init);
