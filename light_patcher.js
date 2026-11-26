Draw.loadPlugin(function(ui) {
    const graph = ui.editor.graph;

    // ==========================================
    // 1. CONFIGURATION & STATE
    // ==========================================
    const CONFIG = {
        targetTag: 'lighting',
        attrs: {
            tags: 'tags',
            model: 'eq-model',
            fid: 'fixture-id',
            cid: 'count-id',
            universe: 'dmx-universe',
            channel: 'dmx-channel',
            wattage: 'eq-wattage',
            amperage: 'eq-amperage',
            weight: 'eq-weight'
        }
    };

    // Dynamic database we can add to via the UI
    const STATE = {
        fixtures: {
            'Eclipse FS Leko': { footprint: 1, wattage: 220, color: '#d5e8d4', stroke: '#82b366', shape: 'trapezoid;perimeter=trapezoidPerimeter;direction=south;' },
            'Diablo S Profile': { footprint: 34, wattage: 550, color: '#dae8fc', stroke: '#6c8ebf', shape: 'ellipse;' },
            'Maverick Storm 2': { footprint: 82, wattage: 800, color: '#f8cecc', stroke: '#b85450', shape: 'hexagon;perimeter=hexagonPerimeter2;' }
        }
    };

    // ==========================================
    // 2. UTILITIES & DOM ELEMENTS
    // ==========================================
    const el = (tag, props = {}, children = []) => {
        const element = document.createElement(tag);
        Object.assign(element, props);
        if (props.style) element.style.cssText = props.style;
        children.forEach(child => element.appendChild(child));
        return element;
    };

    // ==========================================
    // 3. GRAPH SERVICE & LOGIC
    // ==========================================
    const GraphService = {
        getAttr: (cell, key) => {
            if (cell && cell.value && typeof cell.value.getAttribute === 'function') {
                return cell.value.getAttribute(key) || '';
            }
            return '';
        },
        
        setAttr: (cell, key, val) => graph.setAttributeForCell(cell, key, val),

        getLightingCells: (cells) => {
            return cells.filter(cell => {
                if (!graph.getModel().isVertex(cell)) return false;
                const tags = GraphService.getAttr(cell, CONFIG.attrs.tags).toLowerCase();
                return tags.includes(CONFIG.targetTag);
            });
        },

        sortCells: (cells, mode) => {
            if (mode === 'selection') return cells; 
            
            return cells.slice().sort((a, b) => {
                const geoA = graph.getCellGeometry(a);
                const geoB = graph.getCellGeometry(b);
                if (!geoA || !geoB) return 0;
                
                const rowA = Math.floor(geoA.y / 40);
                const rowB = Math.floor(geoB.y / 40);
                
                if (rowA === rowB) return geoA.x - geoB.x; 
                return rowA - rowB; 
            });
        },

        // Drops a new fixture onto the canvas based on the profile
        spawnFixture: (modelName) => {
            const data = STATE.fixtures[modelName];
            if (!data) return;

            graph.getModel().beginUpdate();
            try {
                const doc = mxUtils.createXmlDocument();
                const obj = doc.createElement('object');
                
                // Format matches your exact HTML specs
                const labelHTML = `<b>${modelName}</b><br><font style="font-size: 10px;">FID: %fixture-id%<br>DMX Address:%dmx-universe%.%dmx-channel%<br>Fixture Count: %count-id%</font>`;
                
                obj.setAttribute('label', labelHTML);
                obj.setAttribute('tags', 'equipment, lighting');
                obj.setAttribute('eq-make', 'Custom');
                obj.setAttribute('eq-model', modelName);
                obj.setAttribute('eq-wattage', data.wattage || '0');
                obj.setAttribute('eq-amperage', '0');
                obj.setAttribute('eq-weight', '0');
                obj.setAttribute('eq-ip', '');
                obj.setAttribute('fixture-id', '1');
                obj.setAttribute('count-id', '1');
                obj.setAttribute('dmx-universe', '1');
                obj.setAttribute('dmx-channel', '1');
                obj.setAttribute('placeholders', '1');

                // Get the center of the current screen view
                const pt = graph.getInsertPoint();
                
                const style = `shape=${data.shape}whiteSpace=wrap;html=1;fillColor=${data.color};strokeColor=${data.stroke};strokeWidth=2;placeholders=1;verticalLabelPosition=bottom;verticalAlign=top;align=center;fontFamily=Helvetica;fontSize=11;spacingTop=4;`;
                
                const v = graph.insertVertex(graph.getDefaultParent(), null, obj, pt.x, pt.y, 50, 50, style);
                graph.setSelectionCell(v);
            } finally {
                graph.getModel().endUpdate();
            }
        }
    };

    // ==========================================
    // 4. THE AUTO-PATCH & ID ENGINES
    // ==========================================
    const handleAutoID = () => {
        let rawCells = graph.getSelectionCells();
        let lights = GraphService.getLightingCells(rawCells);
        
        if (lights.length === 0) return alert("Please select at least one valid lighting fixture.");

        const prefix = UI.inputs.idPrefix.value.trim();
        const startNum = parseInt(UI.inputs.idStart.value) || 1;
        const sortMode = UI.inputs.sortMode.value;

        lights = GraphService.sortCells(lights, sortMode);

        graph.getModel().beginUpdate();
        try {
            lights.forEach((cell, index) => {
                const newID = `${prefix}${startNum + index}`;
                const newCount = index + 1;
                
                GraphService.setAttr(cell, CONFIG.attrs.fid, newID);
                GraphService.setAttr(cell, CONFIG.attrs.cid, newCount);
            });
        } finally {
            graph.getModel().endUpdate();
        }
    };

    const handleAutoPatch = () => {
        let rawCells = graph.getSelectionCells();
        let lights = GraphService.getLightingCells(rawCells);
        
        if (lights.length === 0) return alert("Please select at least one valid lighting fixture.");

        let currentU = parseInt(UI.inputs.patchUniverse.value) || 1;
        let currentC = parseInt(UI.inputs.patchChannel.value) || 1;
        const sortMode = UI.inputs.sortMode.value;

        lights = GraphService.sortCells(lights, sortMode);

        graph.getModel().beginUpdate();
        try {
            lights.forEach(cell => {
                const modelName = GraphService.getAttr(cell, CONFIG.attrs.model);
                const fixtureData = STATE.fixtures[modelName];
                const footprint = fixtureData ? parseInt(fixtureData.footprint) : 1; 

                if ((currentC + footprint - 1) > 512) {
                    currentU += 1; 
                    currentC = 1;  
                }

                GraphService.setAttr(cell, CONFIG.attrs.universe, currentU);
                GraphService.setAttr(cell, CONFIG.attrs.channel, currentC);

                currentC += footprint;
            });
        } finally {
            graph.getModel().endUpdate();
        }
    };

    const handleCreateFixture = () => {
        const name = UI.inputs.newFixName.value.trim();
        const fp = UI.inputs.newFixFootprint.value;
        const watts = UI.inputs.newFixWattage.value;
        const color = UI.inputs.newFixColor.value || '#e0e0e0';

        if (!name || !fp) return alert("Please provide a Name and DMX Footprint.");

        // Add to our running database
        STATE.fixtures[name] = {
            footprint: fp,
            wattage: watts,
            color: color,
            stroke: '#333333',
            shape: 'ellipse;' // Default custom shapes to circles
        };

        // Clear inputs
        UI.inputs.newFixName.value = '';
        UI.inputs.newFixFootprint.value = '';
        UI.inputs.newFixWattage.value = '';

        // Refresh the button library UI
        renderLibraryButtons();
    };

    // ==========================================
    // 5. UI CONTROLLER 
    // ==========================================
    const UI = { inputs: {}, window: null, libContainer: null };

    const renderLibraryButtons = () => {
        UI.libContainer.innerHTML = ''; // clear old buttons
        Object.keys(STATE.fixtures).forEach(modelName => {
            const data = STATE.fixtures[modelName];
            const btn = el('button', { 
                innerHTML: `<b>${modelName}</b><br><span style="font-size:10px; font-weight:normal;">${data.footprint}ch | ${data.wattage}W</span>`,
                style: `width:48%; cursor:pointer; background:${data.color}; color:#000; border:1px solid ${data.stroke}; padding:6px; border-radius:3px; margin-bottom:6px; text-align:center; font-size:11px; line-height:1.2;`
            });
            btn.onclick = () => GraphService.spawnFixture(modelName);
            UI.libContainer.appendChild(btn);
        });
    };

    const buildInterface = () => {
        const inputStyle = 'width:100%; padding:6px; box-sizing:border-box; border:1px solid #ccc; border-radius:3px; margin-bottom:8px; color:black; background:white; font-size:12px;';
        const labelStyle = 'font-size:12px; font-weight:bold; color:#555; margin-bottom:4px; display:block;';
        const btnStyle = 'width:100%; cursor:pointer; color:white; border:none; padding:8px; border-radius:3px; font-weight:bold; margin-bottom:12px;';
        const sectionStyle = 'border:1px solid #ddd; padding:10px; border-radius:5px; background:#fff; margin-bottom:12px;';

        // --- FIXTURE LIBRARY ---
        UI.libContainer = el('div', { style: 'display:flex; flex-wrap:wrap; justify-content:space-between; margin-bottom:10px;' });
        
        const libSection = el('div', { style: sectionStyle }, [
            el('label', { innerHTML: '1. Fixture Library (Click to Drop)', style: labelStyle }),
            UI.libContainer
        ]);

        // --- CREATE FIXTURE ---
        UI.inputs.newFixName = el('input', { placeholder: 'Name (e.g. Mac Aura)', style: inputStyle });
        UI.inputs.newFixFootprint = el('input', { type: 'number', placeholder: 'DMX Channels', style: 'width:48%; padding:6px; box-sizing:border-box; border:1px solid #ccc; border-radius:3px; color:black; background:white; font-size:12px;' });
        UI.inputs.newFixWattage = el('input', { type: 'number', placeholder: 'Wattage', style: 'width:48%; padding:6px; box-sizing:border-box; border:1px solid #ccc; border-radius:3px; color:black; background:white; font-size:12px;' });
        UI.inputs.newFixColor = el('input', { type: 'color', value: '#ffffcc', style: 'width:100%; height:30px; border:none; padding:0; cursor:pointer; margin-bottom:8px;' });
        
        const createInputs = el('div', { style: 'display:flex; justify-content:space-between; margin-bottom:8px;' }, [UI.inputs.newFixFootprint, UI.inputs.newFixWattage]);
        const createBtn = el('button', { innerHTML: '➕ Add to Library', style: btnStyle + 'background:#6c757d; margin-bottom:0;' });
        createBtn.onclick = handleCreateFixture;

        const createSection = el('div', { style: sectionStyle + 'background:#f8f9fa;' }, [
            el('label', { innerHTML: 'Create Custom Fixture', style: labelStyle }),
            UI.inputs.newFixName, createInputs, 
            el('label', { innerHTML: 'Fixture Color:', style: 'font-size:10px; color:#777;' }),
            UI.inputs.newFixColor, createBtn
        ]);

        // --- SORTING TOGGLE ---
        const sortSection = el('div', { style: sectionStyle }, [
            el('label', { innerHTML: 'Fixture Processing Order:', style: labelStyle }),
            UI.inputs.sortMode = el('select', { style: inputStyle }, [
                el('option', { value: 'spatial', innerHTML: 'Left-to-Right / Top-Down' }),
                el('option', { value: 'selection', innerHTML: 'Exact Selection Order (Click Order)' })
            ])
        ]);

        // --- AUTO ID SECTION ---
        UI.inputs.idPrefix = el('input', { placeholder: 'e.g. L', value: 'L', style: 'width:48%; padding:6px; box-sizing:border-box; border:1px solid #ccc; border-radius:3px; color:black; background:white; font-size:12px;' });
        UI.inputs.idStart = el('input', { type: 'number', placeholder: 'Start #', value: '1', style: 'width:48%; padding:6px; box-sizing:border-box; border:1px solid #ccc; border-radius:3px; color:black; background:white; font-size:12px;' });
        
        const idInputs = el('div', { style: 'display:flex; justify-content:space-between; margin-bottom:8px;' }, [UI.inputs.idPrefix, UI.inputs.idStart]);
        const runIdBtn = el('button', { innerHTML: '🔢 Auto-Number IDs', style: btnStyle + 'background:#17a2b8; margin-bottom:0;' });
        runIdBtn.onclick = handleAutoID;

        const idSection = el('div', { style: sectionStyle }, [
            el('label', { innerHTML: '2. Auto-Number Fixture IDs', style: labelStyle }),
            idInputs, runIdBtn
        ]);

        // --- AUTO PATCH SECTION ---
        UI.inputs.patchUniverse = el('input', { type: 'number', placeholder: 'Universe', value: '1', style: 'width:48%; padding:6px; box-sizing:border-box; border:1px solid #ccc; border-radius:3px; color:black; background:white; font-size:12px;' });
        UI.inputs.patchChannel = el('input', { type: 'number', placeholder: 'Channel', value: '1', style: 'width:48%; padding:6px; box-sizing:border-box; border:1px solid #ccc; border-radius:3px; color:black; background:white; font-size:12px;' });
        
        const patchInputs = el('div', { style: 'display:flex; justify-content:space-between; margin-bottom:8px;' }, [UI.inputs.patchUniverse, UI.inputs.patchChannel]);
        const runPatchBtn = el('button', { innerHTML: '⚡ Execute DMX Auto-Patch', style: btnStyle + 'background:#28a745; margin-bottom:0;' });
        runPatchBtn.onclick = handleAutoPatch;

        const patchSection = el('div', { style: sectionStyle }, [
            el('label', { innerHTML: '3. DMX Auto-Patching', style: labelStyle }),
            patchInputs, runPatchBtn
        ]);

        // --- WRAPPER ---
        const container = el('div', { style: 'display:flex; flex-direction:column; width:100%; height:100%; padding:10px; box-sizing:border-box; background:#f4f6f9; color:#333; overflow-y:auto;' }, [
            libSection, createSection, sortSection, idSection, patchSection
        ]);

        UI.window = new mxWindow('Lighting Patcher (Ctrl+L)', container, 100, 100, 300, 650, true, true);
        UI.window.destroyOnClose = false; 
        UI.window.setMaximizable(false);
        UI.window.setResizable(true); 
        UI.window.setScrollable(true); 
        UI.window.setVisible(false);
        
        if (UI.window.title) {
            UI.window.title.setAttribute('title', 'Keyboard Shortcut: Ctrl/Cmd + L');
        }

        renderLibraryButtons(); // Draw the initial buttons
    };

    const injectMenu = () => {
        const viewMenu = ui.menus.get('view');
        if (viewMenu) {
            const oldFunct = viewMenu.funct;
            viewMenu.funct = function(menu, parent) {
                oldFunct.apply(this, arguments);
                menu.addSeparator(parent);
                
                const menuItem = menu.addItem('Lighting DMX Patcher (Ctrl+L)', null, () => UI.window.setVisible(!UI.window.isVisible()), parent);
                if (menuItem) menuItem.setAttribute('title', 'Keyboard Shortcut: Ctrl/Cmd + L');
            };
        }
    };

    buildInterface();
    injectMenu();

    // ==========================================
    // 6. KEYBOARD SHORTCUTS
    // ==========================================
    document.addEventListener('keydown', (e) => {
        // Ctrl/Cmd + L (Ensuring Shift is NOT pressed so we don't trigger the layers panel)
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'l') {
            e.preventDefault(); 
            if (UI.window) UI.window.setVisible(!UI.window.isVisible());
        }
    });
});