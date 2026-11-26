VERSION = '0.0.4';

/**
 * Equipment Manager Plugin for draw.io
 * Refactored: Configuration Object, Dependency Injection, and Composable Services
 */
Draw.loadPlugin(function(drawIoUi) {

    // ==========================================
    // 1. CONFIGURATION
    // ==========================================
    const EqConfig = {
        app: {
            titleMain: '🖥️ Equipment Manager',
            titleBuilder: '🏗️ Equipment Builder',
            autoUpdateDelayMs: 500
        },
        shape: {
            defaultWidth: 140,
            defaultLaneColor: '#f5f5f5',
            bodyBgColor: '#ffffff',
            inputBgColor: '#d5e8d4',
            outputBgColor: '#ffe6cc',
            // Base styles (Colors are dynamically injected by the builder)
            parentBaseStyle: "swimlane;fontStyle=1;childLayout=stackLayout;horizontal=1;startSize=40;horizontalStack=0;resizeParent=1;resizeParentMax=0;resizeLast=0;collapsible=1;marginBottom=0;html=1;fontSize=13;rounded=1;absoluteArcSize=1;arcSize=20;swimlaneLine=1;strokeColor=default;fontColor=#333333;strokeWidth=2;",
            infoRowBaseStyle: "text;strokeColor=#666666;align=left;verticalAlign=top;spacingLeft=4;spacingRight=4;overflow=hidden;rotatable=0;points=[[0,0.5],[1,0.5]];portConstraint=eastwest;whiteSpace=wrap;html=1;fontColor=#333333;",
            inputContainerStyle: "swimlane;fontStyle=0;childLayout=stackLayout;horizontal=1;startSize=26;horizontalStack=0;resizeParent=1;resizeParentMax=0;resizeLast=0;collapsible=1;marginBottom=0;html=1;rounded=0;strokeColor=default;separatorColor=none;",
            outputContainerStyle: "swimlane;fontStyle=0;childLayout=stackLayout;horizontal=1;startSize=26;horizontalStack=0;resizeParent=1;resizeParentMax=0;resizeLast=0;collapsible=1;marginBottom=0;html=1;strokeColor=default;rounded=0;connectable=0;",
            portInStyle: "text;strokeColor=default;fillColor=none;align=left;verticalAlign=top;spacingLeft=4;spacingRight=4;overflow=hidden;rotatable=0;points=[[0,0.5],[1,0.5]];portConstraint=eastwest;whiteSpace=wrap;html=1;",
            portOutStyle: "text;strokeColor=default;fillColor=none;align=right;verticalAlign=top;spacingLeft=4;spacingRight=4;overflow=hidden;rotatable=0;points=[[0,0.5],[1,0.5]];portConstraint=eastwest;whiteSpace=wrap;html=1;"
        }
    };

    // ==========================================
    // 2. CORE SERVICES
    // ==========================================
    class DataEngine {
        constructor(graph) {
            this.graph = graph;
            this.model = graph.getModel();
        }

        isEquipment(cell) {
            if (!this.model.isVertex(cell)) return false;
            const value = this.model.getValue(cell);
            return mxUtils.isNode(value) && (value.getAttribute('tags') || '').toLowerCase().includes('equipment');
        }

        getContainerName(cell) {
            const parent = this.model.getParent(cell);
            if (parent && parent !== this.model.getRoot() && parent !== this.graph.getDefaultParent()) {
                const pValue = this.model.getValue(parent);
                return mxUtils.isNode(pValue) ? (pValue.getAttribute('label') || 'Unnamed Container') : (pValue || 'Unnamed Container');
            }
            return 'Unassigned';
        }

        getEquipmentData(displayMode) {
            const cells = Object.values(this.model.cells);
            const data = [];
            cells.forEach(c => {
                if (this.isEquipment(c)) {
                    const value = this.model.getValue(c);
                    data.push({
                        cell: c,
                        label: value.getAttribute('label') || 'Unnamed',
                        make: value.getAttribute('eq-make') || 'Unknown',
                        model: value.getAttribute('eq-model') || 'Unknown',
                        wattage: parseFloat(value.getAttribute('eq-wattage')) || 0,
                        ip: value.getAttribute('eq-ip') || '',
                        container: displayMode === 'container' ? this.getContainerName(c) : 'All'
                    });
                }
            });
            return data;
        }
    }

    class TableRenderer {
        constructor(graph) {
            this.graph = graph;
            this.model = graph.getModel();
        }

        buildHtmlTable(headers, rows, footerHtml = '') {
            let html = '<table style="width:100%; border-collapse: collapse; font-family: Helvetica, Arial, sans-serif; font-size: 12px;" border="1" cellpadding="4">';
            html += '<tr style="background:#eee;">' + headers.map(h => `<th>${h}</th>`).join('') + '</tr>';
            rows.forEach(row => html += '<tr>' + row.map(cell => `<td>${cell}</td>`).join('') + '</tr>');
            if (footerHtml) html += footerHtml;
            return html + '</table>';
        }

        findExistingTable(typeAttr) {
            const cells = Object.values(this.model.cells);
            return cells.find(c => this.model.isVertex(c) && mxUtils.isNode(this.model.getValue(c)) && this.model.getValue(c).getAttribute(typeAttr) === 'true');
        }

        drawTableVertex(typeAttr, title, htmlContent) {
            this.model.beginUpdate();
            try {
                const existingCell = this.findExistingTable(typeAttr);
                const doc = mxUtils.createXmlDocument();
                const obj = doc.createElement('object');
                
                const fullHtml = `<div style="font-family: Helvetica, Arial, sans-serif; font-size: 12px;"><h3 style="margin:0 0 5px 0; background:#333; color:#fff; padding:5px;">${title}</h3>${htmlContent}</div>`;
                obj.setAttribute('label', fullHtml);
                obj.setAttribute(typeAttr, 'true');

                if (existingCell) {
                    this.model.setValue(existingCell, obj);
                    this.graph.updateCellSize(existingCell);
                } else {
                    const parent = this.graph.getDefaultParent();
                    const style = 'text;html=1;whiteSpace=wrap;overflow=hidden;fillColor=#ffffff;strokeColor=#000000;';
                    const v = this.graph.insertVertex(parent, null, obj, 50, 50, 300, 100, style);
                    this.graph.updateCellSize(v);
                }
            } finally {
                this.model.endUpdate();
            }
        }
    }

    // ==========================================
    // 3. ACTION SERVICES (Domain Logic)
    // ==========================================
    class MetadataService {
        constructor(graph) {
            this.graph = graph;
            this.model = graph.getModel();
        }

        applyProvisioning(cell) {
            if (!this.model.isVertex(cell)) return;
            let value = this.model.getValue(cell);
            let obj = mxUtils.isNode(value) ? value.cloneNode(true) : mxUtils.createXmlDocument().createElement('object');
            if (!mxUtils.isNode(value)) obj.setAttribute('label', value || '');

            const currentTags = obj.getAttribute('tags') || '';
            if (!currentTags.toLowerCase().includes('equipment')) obj.setAttribute('tags', currentTags ? currentTags + ' equipment' : 'equipment');
            
            ['eq-make', 'eq-model', 'eq-wattage', 'eq-ip'].forEach(attr => {
                if (!obj.hasAttribute(attr)) obj.setAttribute(attr, '');
            });

            this.model.setValue(cell, obj);
        }

        stripChildren(parentCell) {
            const childCount = this.model.getChildCount(parentCell);
            for (let i = 0; i < childCount; i++) {
                const child = this.model.getChildAt(parentCell, i);
                if (this.model.isVertex(child)) {
                    let value = this.model.getValue(child);
                    if (mxUtils.isNode(value)) {
                        let obj = value.cloneNode(true);
                        let tags = obj.getAttribute('tags') || '';
                        if (tags.toLowerCase().includes('equipment')) {
                            obj.setAttribute('tags', tags.replace(/equipment/gi, '').trim());
                        }
                        ['eq-make', 'eq-model', 'eq-wattage', 'eq-ip'].forEach(attr => obj.removeAttribute(attr));
                        this.model.setValue(child, obj);
                    }
                }
                this.stripChildren(child);
            }
        }

        saveData(cell, dto) {
            this.model.beginUpdate();
            try {
                let value = this.model.getValue(cell).cloneNode(true);
                value.setAttribute('label', dto.label);
                value.setAttribute('eq-make', dto.make);
                value.setAttribute('eq-model', dto.model);
                value.setAttribute('eq-wattage', dto.wattage);
                value.setAttribute('eq-ip', dto.ip);
                this.model.setValue(cell, value);
            } finally {
                this.model.endUpdate();
            }
        }
    }

    class ShapeBuilderService {
        constructor(graph, config) {
            this.graph = graph;
            this.model = graph.getModel();
            this.config = config;
        }

        formatCase(str) {
            if (str === str.toLowerCase()) {
                return str.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
            }
            return str;
        }

        parsePorts(portString) {
            const rawPorts = portString.split(',').map(s => s.trim()).filter(s => s);
            const processed = [];
            const regex = /^(\d+)\s*[xX]\s*(.+)$/i; 

            rawPorts.forEach(port => {
                const match = port.match(regex);
                if (match) {
                    const count = parseInt(match[1], 10);
                    const baseName = this.formatCase(match[2].trim());
                    for (let i = 1; i <= count; i++) processed.push(`${baseName} ${i}`);
                } else {
                    processed.push(this.formatCase(port));
                }
            });
            return processed;
        }

        constructShape(dto) {
            const width = this.config.shape.defaultWidth;
            const inputs = this.parsePorts(dto.inputs);
            const outputs = this.parsePorts(dto.outputs);
            
            this.model.beginUpdate();
            try {
                const parentGroup = this.graph.getDefaultParent();
                
                const doc = mxUtils.createXmlDocument();
                const obj = doc.createElement('UserObject');
                const displayLabel = dto.make ? `${dto.make}<br>${dto.label}` : dto.label;
                obj.setAttribute('label', displayLabel);
                obj.setAttribute('tags', 'equipment');
                obj.setAttribute('eq-make', dto.make);
                obj.setAttribute('eq-model', dto.model);
                obj.setAttribute('eq-wattage', dto.wattage);
                obj.setAttribute('eq-ip', '');

                const parentStyle = `${this.config.shape.parentBaseStyle}fillColor=${dto.laneColor};swimlaneFillColor=${this.config.shape.bodyBgColor};`;
                const mainVertex = this.graph.insertVertex(parentGroup, null, obj, 100, 100, width, 100, parentStyle);

                const stdRowStyle = `${this.config.shape.infoRowBaseStyle}fillColor=${this.config.shape.bodyBgColor};`;
                this.graph.insertVertex(mainVertex, null, 'Info:', 0, 0, width, 26, stdRowStyle);
                this.graph.insertVertex(mainVertex, null, 'IP:', 0, 0, width, 26, stdRowStyle);

                if (inputs.length > 0) {
                    const inStyle = `${this.config.shape.inputContainerStyle}fillColor=${this.config.shape.inputBgColor};swimlaneFillColor=${this.config.shape.bodyBgColor};`;
                    const inputContainer = this.graph.insertVertex(mainVertex, null, 'Input', 0, 0, width, 30, inStyle);
                    inputs.forEach(port => this.graph.insertVertex(inputContainer, null, port, 0, 0, width, 26, this.config.shape.portInStyle));
                }

                if (outputs.length > 0) {
                    const outStyle = `${this.config.shape.outputContainerStyle}fillColor=${this.config.shape.outputBgColor};swimlaneFillColor=${this.config.shape.bodyBgColor};`;
                    const outputContainer = this.graph.insertVertex(mainVertex, null, 'Output', 0, 0, width, 30, outStyle);
                    outputs.forEach(port => this.graph.insertVertex(outputContainer, null, port, 0, 0, width, 26, this.config.shape.portOutStyle));
                }

                this.graph.updateCellSize(mainVertex);
                let geo = this.model.getGeometry(mainVertex);
                geo.width = width; 
                this.model.setGeometry(mainVertex, geo);

                this.graph.setSelectionCell(mainVertex);
            } finally {
                this.model.endUpdate();
            }
        }
    }

    class ReportService {
        constructor(renderer) {
            this.renderer = renderer;
        }

        generateBOM(data) {
            const aggregated = {};
            data.forEach(item => {
                if (!aggregated[item.container]) aggregated[item.container] = {};
                const key = `${item.make}|${item.model}`;
                aggregated[item.container][key] = (aggregated[item.container][key] || 0) + 1;
            });

            const rows = [];
            for (const cont in aggregated) {
                for (const key in aggregated[cont]) {
                    const [make, model] = key.split('|');
                    rows.push([cont, make, model, `<div style="text-align:center;">${aggregated[cont][key]}</div>`]);
                }
            }
            const html = this.renderer.buildHtmlTable(['Container', 'Make', 'Model', 'Qty'], rows);
            this.renderer.drawTableVertex('is-bom-table', '📋 Bill of Materials', html);
        }

        generatePower(data) {
            const byContainer = {};
            let grandTotal = 0;

            data.forEach(item => {
                if (!byContainer[item.container]) byContainer[item.container] = { items: [], subtotal: 0 };
                byContainer[item.container].items.push(item);
                byContainer[item.container].subtotal += item.wattage;
                grandTotal += item.wattage;
            });

            const rows = [];
            for (const cont in byContainer) {
                byContainer[cont].items.forEach(item => {
                    rows.push([cont, item.label, `${item.make} ${item.model}`, `<div style="text-align:right;">${item.wattage}W</div>`]);
                });
                if (cont !== 'All') {
                    rows.push([`<div style="text-align:right; font-weight:bold; background:#f9f9f9;" colspan="3">${cont} Subtotal:</div>`, `<div style="text-align:right; font-weight:bold; background:#f9f9f9;">${byContainer[cont].subtotal}W</div>`]);
                }
            }
            const footer = `<tr style="background:#ffeaa7; font-weight:bold;"><td colspan="3" style="text-align:right;">Grand Total:</td><td style="text-align:right;">${grandTotal}W</td></tr>`;
            const html = this.renderer.buildHtmlTable(['Container', 'Purpose', 'Hardware', 'Wattage'], rows, footer);
            this.renderer.drawTableVertex('is-power-table', '⚡ Power Distribution', html);
        }

        generateIP(data) {
            const ipData = data.filter(item => item.ip && item.ip.trim() !== '');
            ipData.sort((a, b) => {
                const numA = a.ip.split('.').map(Number).reduce((acc, val) => (acc << 8) + val, 0);
                const numB = b.ip.split('.').map(Number).reduce((acc, val) => (acc << 8) + val, 0);
                return numA - numB;
            });

            const rows = ipData.length > 0 
                ? ipData.map(item => [item.container, item.label, `<div style="font-family:monospace;">${item.ip}</div>`])
                : [[`<div style="text-align:center;" colspan="3">No IP addresses assigned.</div>`]];
            const html = this.renderer.buildHtmlTable(['Container', 'Purpose', 'IP Address'], rows);
            this.renderer.drawTableVertex('is-ip-table', '🌐 IP Allocation', html);
        }
    }

    // ==========================================
    // 4. UI BUILDER (View)
    // ==========================================
    class UIManager {
        constructor() {
            this.container = document.createElement('div');
            this.container.style.cssText = 'padding: 12px; font-family: Helvetica, Arial, sans-serif; font-size: 12px;';
            this.elements = {}; 
        }

        addSection(htmlString, parent = this.container) {
            const wrapper = document.createElement('div');
            wrapper.style.marginBottom = '15px';
            wrapper.innerHTML = htmlString;
            parent.appendChild(wrapper);
            return wrapper;
        }

        addButton(id, icon, text, onClick, parent = this.container) {
            const btn = document.createElement('button');
            btn.id = id;
            btn.innerHTML = `${icon} ${text}`;
            btn.style.cssText = 'width: 100%; padding: 5px; margin-bottom: 10px; cursor: pointer;';
            btn.addEventListener('click', onClick);
            parent.appendChild(btn);
            this.elements[id] = btn;
            return btn;
        }

        addFormInput(id, labelText, parent = this.container) {
            const wrapper = document.createElement('div');
            wrapper.style.marginBottom = '5px';
            wrapper.style.display = 'flex';
            wrapper.style.justifyContent = 'space-between';
            wrapper.style.alignItems = 'center';
            wrapper.innerHTML = `<label style="width: 60px; font-weight: bold;">${labelText}</label><input type="text" id="${id}" style="width: 150px; padding: 3px; border: 1px solid #ccc; border-radius: 3px;">`;
            parent.appendChild(wrapper);
            this.elements[id] = wrapper.querySelector(`#${id}`);
        }

        addColorInput(id, labelText, defaultValue, parent = this.container) {
            const wrapper = document.createElement('div');
            wrapper.style.marginBottom = '5px';
            wrapper.style.display = 'flex';
            wrapper.style.justifyContent = 'space-between';
            wrapper.style.alignItems = 'center';
            wrapper.innerHTML = `<label style="width: 60px; font-weight: bold;">${labelText}</label><input type="color" id="${id}" value="${defaultValue}" style="width: 150px; height: 26px; padding: 0; border: 1px solid #ccc; border-radius: 3px; cursor: pointer;">`;
            parent.appendChild(wrapper);
            this.elements[id] = wrapper.querySelector(`#${id}`);
        }

        addTextArea(id, labelText, placeholder, parent = this.container) {
            const wrapper = document.createElement('div');
            wrapper.style.marginBottom = '10px';
            wrapper.innerHTML = `<label style="display:block; font-weight: bold; margin-bottom: 3px;">${labelText}</label><textarea id="${id}" placeholder="${placeholder}" style="width: 100%; height: 50px; padding: 3px; border: 1px solid #ccc; border-radius: 3px; box-sizing: border-box; resize: vertical;"></textarea>`;
            parent.appendChild(wrapper);
            this.elements[id] = wrapper.querySelector(`#${id}`);
        }

        addDivider(parent = this.container) {
            const hr = document.createElement('hr');
            hr.style.cssText = 'border: 0; border-top: 1px solid #ccc; margin: 15px 0;';
            parent.appendChild(hr);
        }

        addContainer(id, parent = this.container) {
            const div = document.createElement('div');
            div.id = id;
            parent.appendChild(div);
            this.elements[id] = div;
            return div;
        }

        getContainer() { return this.container; }
        getVal(id) { return this.elements[id] ? this.elements[id].value : null; }
        setVal(id, val) { if(this.elements[id]) this.elements[id].value = val; }
    }

    // ==========================================
    // 5. PLUGIN CONTROLLER (The Orchestrator)
    // ==========================================
    class PluginController {
        constructor(uiEditor, config) {
            this.uiEditor = uiEditor;
            this.graph = uiEditor.editor.graph;
            this.model = this.graph.getModel();
            this.config = config;
            
            // Dependency Injection
            this.dataEngine = new DataEngine(this.graph);
            this.renderer = new TableRenderer(this.graph);
            this.metadataService = new MetadataService(this.graph);
            this.shapeBuilder = new ShapeBuilderService(this.graph, this.config);
            this.reportService = new ReportService(this.renderer);
            
            this.uiMain = new UIManager();
            this.uiBuilder = new UIManager(); 
            
            this.winMain = null;
            this.winBuilder = null;
            this.updateTimer = null;
            this.state = { autoUpdate: false, displayMode: 'flat', currentSelectedCell: null };

            this.buildUIs();
            this.bindEvents();
        }

        buildUIs() {
            // Main Window UI
            const settings = this.uiMain.addSection(`<label><input type="checkbox" id="eq-auto-update"> <strong>Toggle Auto-Update Tables</strong></label><br><br><strong style="display:block; margin-bottom: 5px;">Display Mode:</strong><label style="margin-right: 10px;"><input type="radio" name="eq-display-mode" value="flat" checked> Flat List</label><label><input type="radio" name="eq-display-mode" value="container"> Group by Container</label>`);
            this.uiMain.elements.autoUpdate = settings.querySelector('#eq-auto-update');
            this.uiMain.elements.radios = settings.querySelectorAll('input[name="eq-display-mode"]');
            this.uiMain.addDivider();

            this.uiMain.addSection(`<strong style="display:block; margin-bottom: 5px;">🛠️ Provisioning Tool:</strong>`);
            this.uiMain.addButton('btn-prov', '🔲', 'Inject Data into Selection', () => this.handleProvision());
            this.uiMain.addButton('btn-grp-prov', '📦', 'Group & Provision as Single Item', () => this.handleGroupProvision());
            this.uiMain.addButton('btn-open-build', '🏗️', 'Open Equipment Builder', () => this.toggleWindow(this.winBuilder, this.uiBuilder, this.config.app.titleBuilder, 330, 485));
            this.uiMain.addDivider();

            const edDiv = this.uiMain.addContainer('editor-section');
            edDiv.style.display = 'none'; 
            this.uiMain.addSection(`<strong style="display:block; margin-bottom: 5px;">✏️ Edit Equipment:</strong>`, edDiv);
            this.uiMain.addFormInput('input-label', 'Purpose', edDiv);
            this.uiMain.addFormInput('input-make', 'Make', edDiv);
            this.uiMain.addFormInput('input-model', 'Model', edDiv);
            this.uiMain.addFormInput('input-wattage', 'Watts', edDiv);
            this.uiMain.addFormInput('input-ip', 'IP Addr', edDiv);
            this.uiMain.addButton('btn-save', '💾', 'Save Changes', () => this.handleSave(), edDiv);
            this.uiMain.addDivider(edDiv);

            this.uiMain.addButton('btn-bom', '📋', 'Insert / Refresh BOM', () => this.refreshTable('bom'));
            this.uiMain.addButton('btn-power', '⚡', 'Insert / Refresh Power', () => this.refreshTable('power'));
            this.uiMain.addButton('btn-ip', '🌐', 'Insert / Refresh IP List', () => this.refreshTable('ip'));

            // Builder Window UI
            this.uiBuilder.addSection(`<strong style="display:block; margin-bottom: 5px; font-size: 14px;">🏗️ Advanced Shape Builder</strong><div style="color:#666; margin-bottom: 10px;">Generates a dynamic StackLayout shape.</div>`);
            this.uiBuilder.addFormInput('build-label', 'Label/Name');
            this.uiBuilder.addFormInput('build-make', 'Make');
            this.uiBuilder.addFormInput('build-model', 'Model');
            this.uiBuilder.addFormInput('build-wattage', 'Watts');
            this.uiBuilder.addColorInput('build-color', 'Lane Color', this.config.shape.defaultLaneColor);
            this.uiBuilder.addDivider();
            this.uiBuilder.addTextArea('build-inputs', 'Input Ports', '4x SDI, HDMI In...');
            this.uiBuilder.addTextArea('build-outputs', 'Output Ports', '2x DP Out, Audio...');
            this.uiBuilder.addButton('btn-generate', '🚀', 'Generate & Insert Shape', () => this.handleShapeBuild());
        }

        bindEvents() {
            this.uiMain.elements.autoUpdate.addEventListener('change', (e) => this.state.autoUpdate = e.target.checked);
            this.uiMain.elements.radios.forEach(r => r.addEventListener('change', (e) => { 
                this.state.displayMode = e.target.value; 
                this.refreshActiveTables(); 
            }));
            
            this.model.addListener(mxEvent.CHANGE, () => {
                if (!this.state.autoUpdate) return;
                clearTimeout(this.updateTimer);
                this.updateTimer = setTimeout(() => this.refreshActiveTables(), this.config.app.autoUpdateDelayMs);
            });
            
            this.graph.getSelectionModel().addListener(mxEvent.CHANGE, () => this.onSelectionChanged());

            // --- FIXED: Action, Shortcut, and View Menu Injection ---
            
            // 1. Register the action to toggle the window
            this.uiEditor.actions.addAction('toggleEq', () => {
                this.toggleWindow(this.winMain, this.uiMain, this.config.app.titleMain, 50, 480);
            });

            // 2. Bind the Keyboard Shortcut (Ctrl + Shift + E)
            // 69 = Keycode for E. Signature: bindAction(keycode, control, key, shift)
            this.uiEditor.keyHandler.bindAction(69, true, 'toggleEq', true);

            // 3. Safely inject the toggle button into the native "View" menu
            const viewMenu = this.uiEditor.menus.get('view');
            if (viewMenu) {
                const oldFunct = viewMenu.funct;
                const self = this; // Capture the controller's 'this' context safely
                
                viewMenu.funct = function(menuObj, parent) {
                    // Run the standard draw.io View menu builder first
                    oldFunct.apply(this, arguments);
                    
                    // Append our plugin to the very bottom
                    menuObj.addSeparator(parent);
                    menuObj.addItem('Equipment Manager (Ctrl+Shift+E)', null, function() {
                        self.uiEditor.actions.get('toggleEq').funct();
                    }, parent, null, 'Ctrl+Shift+E');
                };
            }
        }

        toggleWindow(winRef, uiMan, title, x, h) {
            if (!winRef) {
                winRef = new mxWindow(title, uiMan.getContainer(), x, 50, 260, h, true, true);
                winRef.setMaximizable(false);
                winRef.setScrollable(true);
                winRef.setResizable(true);
                if(title === this.config.app.titleMain) this.winMain = winRef;
                if(title === this.config.app.titleBuilder) this.winBuilder = winRef;
            }
            winRef.setVisible(!winRef.isVisible());
        }

        // --- Action Handlers (Controller delegates to Services) ---
        handleProvision() {
            const cells = this.graph.getSelectionCells();
            if (cells.length === 0) return mxUtils.alert('Select shapes to provision.');
            this.model.beginUpdate();
            try {
                cells.forEach(c => {
                    this.metadataService.applyProvisioning(c);
                    if (this.model.getChildCount(c) > 0) this.metadataService.stripChildren(c);
                });
            } finally { this.model.endUpdate(); }
            this.uiEditor.editor.setStatus(`<div style="padding:5px; color:green;">Provisioned ${cells.length} shapes.</div>`);
            this.onSelectionChanged();
        }

        handleGroupProvision() {
            const cells = this.graph.getSelectionCells();
            if (cells.length === 0) return mxUtils.alert('Select shapes to group.');
            this.model.beginUpdate();
            try {
                const groupCell = this.graph.groupCells(null, 0, cells);
                this.metadataService.applyProvisioning(groupCell);
                this.metadataService.stripChildren(groupCell);
                this.graph.setSelectionCell(groupCell);
            } finally { this.model.endUpdate(); }
            this.uiEditor.editor.setStatus(`<div style="padding:5px; color:green;">Grouped and provisioned.</div>`);
        }

        handleShapeBuild() {
            const dto = {
                label: this.uiBuilder.getVal('build-label') || 'New Equipment',
                make: this.uiBuilder.getVal('build-make') || '',
                model: this.uiBuilder.getVal('build-model') || '',
                wattage: this.uiBuilder.getVal('build-wattage') || '',
                laneColor: this.uiBuilder.getVal('build-color') || this.config.shape.defaultLaneColor,
                inputs: this.uiBuilder.getVal('build-inputs') || '',
                outputs: this.uiBuilder.getVal('build-outputs') || ''
            };
            this.shapeBuilder.constructShape(dto);
            this.uiEditor.editor.setStatus(`<div style="padding:5px; color:green;">Shape generated.</div>`);
        }

        handleSave() {
            if (!this.state.currentSelectedCell) return;
            const dto = {
                label: this.uiMain.getVal('input-label'),
                make: this.uiMain.getVal('input-make'),
                model: this.uiMain.getVal('input-model'),
                wattage: this.uiMain.getVal('input-wattage'),
                ip: this.uiMain.getVal('input-ip')
            };
            this.metadataService.saveData(this.state.currentSelectedCell, dto);
            this.uiEditor.editor.setStatus(`<div style="padding:5px; color:green;">Equipment saved!</div>`);
        }

        refreshTable(type) {
            const data = this.dataEngine.getEquipmentData(this.state.displayMode);
            if (type === 'bom') this.reportService.generateBOM(data);
            if (type === 'power') this.reportService.generatePower(data);
            if (type === 'ip') this.reportService.generateIP(data);
        }

        refreshActiveTables() {
            const data = this.dataEngine.getEquipmentData(this.state.displayMode);
            if (this.renderer.findExistingTable('is-bom-table')) this.reportService.generateBOM(data);
            if (this.renderer.findExistingTable('is-power-table')) this.reportService.generatePower(data);
            if (this.renderer.findExistingTable('is-ip-table')) this.reportService.generateIP(data);
        }

        onSelectionChanged() {
            const cells = this.graph.getSelectionCells();
            const editorSec = this.uiMain.elements['editor-section'];
            
            if (cells.length === 1 && this.dataEngine.isEquipment(cells[0])) {
                const cell = cells[0];
                this.state.currentSelectedCell = cell;
                const v = this.model.getValue(cell);
                this.uiMain.setVal('input-label', v.getAttribute('label') || '');
                this.uiMain.setVal('input-make', v.getAttribute('eq-make') || '');
                this.uiMain.setVal('input-model', v.getAttribute('eq-model') || '');
                this.uiMain.setVal('input-wattage', v.getAttribute('eq-wattage') || '');
                this.uiMain.setVal('input-ip', v.getAttribute('eq-ip') || '');
                editorSec.style.display = 'block';
            } else {
                this.state.currentSelectedCell = null;
                editorSec.style.display = 'none';
            }
        }
    }

    // Initialize the App
    const app = new PluginController(drawIoUi, EqConfig);
    app.toggleWindow(app.winMain, app.uiMain, EqConfig.app.titleMain, 50, 480);
});