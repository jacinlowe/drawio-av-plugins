Draw.loadPlugin(function(ui) {
    const graph = ui.editor.graph;

    let lastInventoryState = "";

    // ==========================================
    // 1. CONFIGURATION
    // ==========================================
    const CONFIG = {
        defaultUnit: 'ft',
        highlightColor: '#ff0000',
        highlightDuration: 3000,
        attrs: {
            length: 'cable-length',
            type: 'line-type',
            tags: 'tags',
            targetTag: 'cable',
            tableMarker: 'is-cable-table'
        },
        sharedStyles: {
            strokeWidth: 3,
            edgeStyle: 'orthogonalEdgeStyle',
            jumpStyle: 'gap',
            rounded: 1,
            fontSize: 13,
            fontStyle: 1,
            labelBackgroundColor: 'none'
        },
        cableTypes: {
            'SDI': { color: '00FF00', startArrow: 'none', endArrow: 'classic', startFill: 0, endFill: 1 },
            'HDMI': { color: 'EF3025', startArrow: 'oval', endArrow: 'classic', startFill: 1, endFill: 1 },
            'ETHERNET': { color: '000000', startArrow: 'diamond', endArrow: 'diamond', startFill: 1, endFill: 1 },
            'DMX': { color: 'FFFF00', startArrow: 'none', endArrow: 'classic', startFill: 0, endFill: 1 },
            'XLR': { color: 'CC00CC', startArrow: 'none', endArrow: 'classic', startFill: 0, endFill: 1 },
            'FIBER': { color: '00FFFF', startArrow: 'none', endArrow: 'classic', startFill: 0, endFill: 1 },
            'USB': { color: 'FF9104', startArrow: 'oval', endArrow: 'oval', startFill: 1, endFill: 1 },
            'DISPLAYPORT': { color: '3333FF', startArrow: 'none', endArrow: 'classic', startFill: 0, endFill: 1 }
        }
    };

    // ==========================================
    // 2. UTILITIES & FACTORIES
    // ==========================================
    const parseLength = (str) => {
        if (!str) return 0;
        const num = parseFloat(str.replace(/[^0-9.]/g, ''));
        return isNaN(num) ? 0 : num;
    };

    const formatLengthInput = (val) => {
        val = val.trim();
        return /^\d+(\.\d+)?$/.test(val) ? val + CONFIG.defaultUnit : val;
    };

    const el = (tag, props = {}, children = []) => {
        const element = document.createElement(tag);
        Object.assign(element, props);
        if (props.style) element.style.cssText = props.style;
        children.forEach(child => element.appendChild(child));
        return element;
    };

    // ==========================================
    // 3. GRAPH SERVICE
    // ==========================================
    const GraphService = {
        batchUpdate: (cells, updateFn) => {
            if (!cells || cells.length === 0) return;
            graph.getModel().beginUpdate();
            try {
                cells.forEach(cell => {
                    if (graph.getModel().isEdge(cell)) updateFn(cell);
                });
            } finally {
                graph.getModel().endUpdate();
            }
        },

        getAttr: (cell, key) => {
            if (cell && cell.value && typeof cell.value.getAttribute === 'function') {
                return cell.value.getAttribute(key) || '';
            }
            return '';
        },
        
        setAttr: (cell, key, val) => graph.setAttributeForCell(cell, key, val),

        ensureTag: (cell, tag) => {
            const currentTags = GraphService.getAttr(cell, CONFIG.attrs.tags);
            if (!currentTags.toLowerCase().includes(tag)) {
                GraphService.setAttr(cell, CONFIG.attrs.tags, (currentTags + ` ${tag}`).trim());
            }
        },

        centerLabel: (cell) => {
            graph.setCellStyles(mxConstants.STYLE_ALIGN, mxConstants.ALIGN_CENTER, [cell]);
            graph.setCellStyles(mxConstants.STYLE_VERTICAL_ALIGN, mxConstants.ALIGN_MIDDLE, [cell]);
            graph.setCellStyles(mxConstants.STYLE_LABEL_POSITION, mxConstants.ALIGN_CENTER, [cell]);
            graph.setCellStyles(mxConstants.STYLE_VERTICAL_LABEL_POSITION, mxConstants.ALIGN_MIDDLE, [cell]);
        },

        updateLabelWithLength: (cell, newLen) => {
            const oldLen = GraphService.getAttr(cell, CONFIG.attrs.length);
            let label = graph.convertValueToString(cell) || '';
            
            if (oldLen) {
                const escapedOldLen = oldLen.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
                const regex = new RegExp(`(?:<br\\s*\\/?>|\\n)?\\s*\\(${escapedOldLen}\\)$`, 'i');
                label = label.replace(regex, '').trim();
            }

            if (label === '') {
                const type = GraphService.determineFormat(cell);
                if (type !== 'OTHER') {
                    label = type;
                }
            }
            
            const separator = (label !== '') ? (graph.isHtmlLabel(cell) ? '<br>' : '\n') : '';
            GraphService.setAttr(cell, 'label', label + separator + `(${newLen})`);
            GraphService.centerLabel(cell);
        },

        determineFormat: (cell) => {
            const explicitType = GraphService.getAttr(cell, CONFIG.attrs.type).toUpperCase();
            if (explicitType) return explicitType;

            const style = graph.getCellStyle(cell);
            const color = (style['strokeColor'] || '').replace('#', '').toUpperCase();
            
            const matchedType = Object.keys(CONFIG.cableTypes).find(key => CONFIG.cableTypes[key].color === color);
            return matchedType || 'OTHER';
        },

        syncColorToType: (cell) => {
            const type = GraphService.getAttr(cell, CONFIG.attrs.type).toUpperCase();
            if (type && CONFIG.cableTypes[type]) {
                const styleData = CONFIG.cableTypes[type];
                const shared = CONFIG.sharedStyles;
                
                graph.setCellStyles(mxConstants.STYLE_STROKEWIDTH, shared.strokeWidth, [cell]);
                graph.setCellStyles(mxConstants.STYLE_EDGE, shared.edgeStyle, [cell]);
                graph.setCellStyles('jumpStyle', shared.jumpStyle, [cell]);
                graph.setCellStyles(mxConstants.STYLE_ROUNDED, shared.rounded, [cell]);
                graph.setCellStyles(mxConstants.STYLE_FONTSIZE, shared.fontSize, [cell]);
                graph.setCellStyles(mxConstants.STYLE_FONTSTYLE, shared.fontStyle, [cell]);
                graph.setCellStyles(mxConstants.STYLE_LABEL_BACKGROUNDCOLOR, shared.labelBackgroundColor, [cell]);

                graph.setCellStyles(mxConstants.STYLE_STROKECOLOR, '#' + styleData.color, [cell]);
                graph.setCellStyles(mxConstants.STYLE_STARTARROW, styleData.startArrow, [cell]);
                graph.setCellStyles(mxConstants.STYLE_ENDARROW, styleData.endArrow, [cell]);
                graph.setCellStyles('startFill', styleData.startFill, [cell]);
                graph.setCellStyles('endFill', styleData.endFill, [cell]);

                let label = graph.convertValueToString(cell) || '';
                if (label.trim() === '') {
                    GraphService.setAttr(cell, 'label', type);
                }
                GraphService.centerLabel(cell);
            }
        },

        getInventoryData: () => {
            const model = graph.getModel();
            const cells = model.getChildren(graph.getDefaultParent());
            const inventory = {}; 
            
            if (cells) {
                cells.forEach(cell => {
                    if (model.isEdge(cell) && GraphService.getAttr(cell, CONFIG.attrs.tags).toLowerCase().includes(CONFIG.attrs.targetTag)) {
                        const format = GraphService.determineFormat(cell);
                        const len = GraphService.getAttr(cell, CONFIG.attrs.length) || 'Unset';
                        
                        if (!inventory[format]) {
                            inventory[format] = { total: 0, lengths: {} };
                        }
                        
                        inventory[format].lengths[len] = (inventory[format].lengths[len] || 0) + 1;
                        inventory[format].total += 1;
                    }
                });
            }
            return inventory;
        }
    };

    // ==========================================
    // 4. HIGHLIGHT MANAGER
    // ==========================================
    const HighlightManager = {
        active: [],
        clear: () => {
            HighlightManager.active.forEach(hl => hl.destroy());
            HighlightManager.active = [];
        },
        highlightCells: (cells) => {
            HighlightManager.clear();
            cells.forEach(cell => {
                const state = graph.view.getState(cell);
                if (state) {
                    const hl = new mxCellHighlight(graph, CONFIG.highlightColor, 4);
                    hl.highlight(state);
                    HighlightManager.active.push(hl);
                }
            });
            setTimeout(HighlightManager.clear, CONFIG.highlightDuration);
        }
    };
    graph.getSelectionModel().addListener(mxEvent.CHANGE, HighlightManager.clear);

    const highlightSpecificCables = (targetFormat, targetLength = null) => {
        const model = graph.getModel();
        const parent = graph.getDefaultParent();
        const cells = model.getChildren(parent);
        const toHighlight = [];
        
        if (cells) {
            cells.forEach(cell => {
                if (model.isEdge(cell) && GraphService.getAttr(cell, CONFIG.attrs.tags).toLowerCase().includes(CONFIG.attrs.targetTag)) {
                    const format = GraphService.determineFormat(cell);
                    if (format === targetFormat) {
                        const len = GraphService.getAttr(cell, CONFIG.attrs.length) || 'Unset';
                        if (targetLength === null || len === targetLength) {
                            toHighlight.push(cell);
                        }
                    }
                }
            });
        }
        
        if (toHighlight.length > 0) {
            graph.setSelectionCells(toHighlight);
            HighlightManager.highlightCells(toHighlight);
        }
    };

    // ==========================================
    // 5. UI CONTROLLER 
    // ==========================================
    const UI = { inputs: {}, resultsArea: null, window: null };

    const handleApplyLength = () => {
        const val = formatLengthInput(UI.inputs.length.value);
        if (!val) return;
        GraphService.batchUpdate(graph.getSelectionCells(), (cell) => {
            GraphService.updateLabelWithLength(cell, val);
            GraphService.setAttr(cell, CONFIG.attrs.length, val);
            
            if (UI.inputs.tagToggle.checked) {
                GraphService.ensureTag(cell, CONFIG.attrs.targetTag);
            }
        });
        HighlightManager.clear();
    };

    const handleOverrideType = () => {
        const selectedType = UI.inputs.type.value;
        GraphService.batchUpdate(graph.getSelectionCells(), (cell) => {
            GraphService.setAttr(cell, CONFIG.attrs.type, selectedType);
            GraphService.syncColorToType(cell);
        });
        HighlightManager.clear();
    };

    const handleAudit = () => {
        const model = graph.getModel();
        const unassigned = Object.values(model.cells).filter(cell => {
            if (!model.isEdge(cell)) return false;
            const len = GraphService.getAttr(cell, CONFIG.attrs.length);
            return !len || len.trim() === '';
        });

        const btn = UI.inputs.auditBtn;
        const defaultText = btn.innerHTML;

        if (unassigned.length > 0) {
            graph.setSelectionCells(unassigned);
            HighlightManager.highlightCells(unassigned);
            btn.innerHTML = `⚠️ Found ${unassigned.length} Missing!`;
        } else {
            btn.innerHTML = '✅ All Lines Assigned!';
            btn.style.background = '#28a745';
        }

        setTimeout(() => {
            btn.innerHTML = defaultText;
            btn.style.background = '#dc3545';
        }, CONFIG.highlightDuration);
    };

    // --- HTML TABLE GENERATOR ---
    const handleDrawTable = (isSilentUpdate = false) => {
        const inventory = GraphService.getInventoryData();
        lastInventoryState = JSON.stringify(inventory);
        
        let hasData = Object.keys(inventory).length > 0;

        graph.getModel().beginUpdate();
        try {
            let startX = 0;
            let startY = 0;
            let existingTable = null;

            const cells = graph.getModel().getChildren(graph.getDefaultParent());
            if (cells) {
                cells.forEach(cell => {
                    if (GraphService.getAttr(cell, CONFIG.attrs.tableMarker) === 'true') {
                        existingTable = cell;
                    }
                });
            }

            if (existingTable) {
                const geo = graph.getCellGeometry(existingTable);
                startX = geo.x;
                startY = geo.y;
                graph.removeCells([existingTable], true); 
            }

            if (!hasData) {
                if (!isSilentUpdate) alert("No tagged cables found. Cannot generate table.");
                return;
            }

            const tableStyle = 'shape=table;startSize=30;container=1;collapsible=0;childLayout=tableLayout;fixedRows=1;rowLines=1;fontStyle=1;align=center;resizeLast=1;fillColor=#ffffff;strokeColor=#c4cacc;';
            const rowStyle = 'shape=tableRow;horizontal=0;startSize=0;swimlaneHead=0;swimlaneBody=0;top=0;left=0;bottom=0;right=0;collapsible=0;dropTarget=0;fillColor=none;points=[[0,0.5],[1,0.5]];portConstraint=eastwest;';
            const baseCellStyle = 'shape=partialRectangle;html=1;whiteSpace=wrap;connectable=0;top=0;left=0;bottom=1;right=0;overflow=hidden;pointerEvents=1;strokeColor=#c4cacc;';
            const headerStyle = baseCellStyle + 'fillColor=#204d74;fontColor=#ffffff;fontStyle=1;'; 
            const categoryStyle = baseCellStyle + 'fillColor=#e2e8f0;fontColor=#000000;fontStyle=1;';
            const detailStyle = baseCellStyle + 'fillColor=#ffffff;fontColor=#333333;';

            const doc = mxUtils.createXmlDocument();
            const obj = doc.createElement('object');
            obj.setAttribute('label', 'Cable Count Inventory');
            obj.setAttribute(CONFIG.attrs.tableMarker, 'true');

            const table = graph.insertVertex(graph.getDefaultParent(), null, obj, startX, startY, 260, 0, tableStyle);

            const headerRow = graph.insertVertex(table, null, '', 0, 0, 260, 30, rowStyle);
            graph.insertVertex(headerRow, null, 'Cable Type', 0, 0, 110, 30, headerStyle + 'align=right;');
            graph.insertVertex(headerRow, null, 'Length', 0, 0, 80, 30, headerStyle + 'align=center;');
            graph.insertVertex(headerRow, null, 'Qty', 0, 0, 70, 30, headerStyle + 'align=left;');

            let totalTableHeight = 60; 

            const sortedFormats = Object.keys(inventory).sort();

            for (const format of sortedFormats) {
                const data = inventory[format];
                const colorHex = CONFIG.cableTypes[format] ? `#${CONFIG.cableTypes[format].color}` : '#cccccc';
                const catLabel = `<div style="text-align:right; padding-right:5px;"><span style="display:inline-block; width:8px; height:8px; background-color:${colorHex}; margin-right:4px; border-radius:50%;"></span>${format}</div>`;
                
                const catRow = graph.insertVertex(table, null, '', 0, 0, 260, 26, rowStyle);
                graph.insertVertex(catRow, null, catLabel, 0, 0, 110, 26, categoryStyle + 'align=right;');
                graph.insertVertex(catRow, null, 'TOTAL', 0, 0, 80, 26, categoryStyle + 'align=center;fontColor=#666666;fontStyle=0;');
                graph.insertVertex(catRow, null, String(data.total), 0, 0, 70, 26, categoryStyle + 'align=left;paddingLeft=5px;');
                totalTableHeight += 26;

                const sortedLengths = Object.keys(data.lengths).sort((a, b) => parseLength(a) - parseLength(b));

                for (const len of sortedLengths) {
                    const count = data.lengths[len];
                    const dataRow = graph.insertVertex(table, null, '', 0, 0, 260, 26, rowStyle);
                    graph.insertVertex(dataRow, null, '↳', 0, 0, 110, 26, detailStyle + 'align=right;fontColor=#999999;paddingRight=10px;');
                    graph.insertVertex(dataRow, null, len, 0, 0, 80, 26, detailStyle + 'align=center;');
                    graph.insertVertex(dataRow, null, String(count), 0, 0, 70, 26, detailStyle + 'align=left;paddingLeft=5px;');
                    
                    totalTableHeight += 26;
                }
            }

            const geo = graph.getCellGeometry(table);
            geo.height = totalTableHeight;
            graph.getModel().setGeometry(table, geo);

        } finally {
            graph.getModel().endUpdate();
        }
    };

    // ==========================================
    // 6. AUTO-UPDATER & EVENT LISTENERS
    // ==========================================
    let isAutoUpdating = false;

    graph.getModel().addListener(mxEvent.CHANGE, (sender, evt) => {
        if (isAutoUpdating) return;
        
        const parent = graph.getDefaultParent();
        if (!parent) return; 

        const cells = graph.getModel().getChildren(parent);
        if (!cells) return;

        const currentInventory = GraphService.getInventoryData();
        const currentInventoryStr = JSON.stringify(currentInventory);

        refreshInventoryUI(currentInventory);

        if (UI.inputs.autoUpdateToggle && !UI.inputs.autoUpdateToggle.checked) return;
        if (currentInventoryStr === lastInventoryState) return; 

        let tableExists = false;
        for (let i = 0; i < cells.length; i++) {
            if (GraphService.getAttr(cells[i], CONFIG.attrs.tableMarker) === 'true') {
                tableExists = true;
                break;
            }
        }

        if (tableExists) {
            isAutoUpdating = true;
            handleDrawTable(true);
            isAutoUpdating = false;
        }
    });

    const refreshInventoryUI = (inventoryData = null) => {
        const inventory = inventoryData || GraphService.getInventoryData();
        
        if (UI.resultsArea) UI.resultsArea.innerHTML = '';
        
        const header = el('div', { innerHTML: '<strong>Project Totals</strong><hr style="margin:5px 0; border:0; border-top:1px solid #ccc;">' });
        UI.resultsArea.appendChild(header);

        const sortedFormats = Object.keys(inventory).sort();
        
        if (sortedFormats.length === 0) {
            UI.resultsArea.appendChild(el('div', { innerHTML: 'No cables found.', style: 'color:#666;' }));
            return;
        }
        
        for (const format of sortedFormats) {
            const data = inventory[format];
            
            const formatHeader = el('div', { 
                innerHTML: `<b>${format} (Total: ${data.total})</b>`, 
                style: 'margin-top:8px; color:#0055aa; cursor:pointer; padding:3px; border-radius:3px; transition: background 0.2s;' 
            });
            formatHeader.onmouseover = () => formatHeader.style.backgroundColor = '#eef';
            formatHeader.onmouseout = () => formatHeader.style.backgroundColor = 'transparent';
            formatHeader.onclick = () => highlightSpecificCables(format); 
            
            UI.resultsArea.appendChild(formatHeader);
            
            const sortedLengths = Object.keys(data.lengths).sort((a, b) => parseLength(a) - parseLength(b));
            
            for (const len of sortedLengths) {
                const count = data.lengths[len];
                const subTotal = count * parseLength(len);
                
                const row = el('div', { 
                    innerHTML: `<span>↳ ${count}x ${len}</span> <span>${subTotal}${CONFIG.defaultUnit}</span>`,
                    style: 'display:flex; justify-content:space-between; margin-bottom:2px; font-size:11px; cursor:pointer; padding:3px; border-radius:3px; transition: background 0.2s;'
                });
                row.onmouseover = () => row.style.backgroundColor = '#e2e8f0';
                row.onmouseout = () => row.style.backgroundColor = 'transparent';
                row.onclick = () => highlightSpecificCables(format, len); 
                
                UI.resultsArea.appendChild(row);
            }
        }
    };

    // ==========================================
    // 7. BUILD UI & INJECT
    // ==========================================
    const buildInterface = () => {
        const inputStyle = 'width:100%; padding:6px; box-sizing:border-box; border:1px solid #ccc; border-radius:3px; margin-bottom:8px; color:black; background:white;';
        const btnStyle = 'width:100%; cursor:pointer; color:white; border:none; padding:8px; border-radius:3px; font-weight:bold; margin-bottom:8px;';

        const lengthInputWrapper = el('div', { style: 'display:flex; flex-direction:column; margin-bottom:12px; border:1px solid #ddd; padding:10px; border-radius:5px; background:#fff;' });
        
        UI.inputs.length = el('input', { placeholder: `e.g. 25 (defaults to ${CONFIG.defaultUnit})`, style: inputStyle });
        
        const tagToggleWrapper = el('div', { style: 'display:flex; align-items:center; margin-bottom:8px; font-size:12px;' });
        UI.inputs.tagToggle = el('input', { type: 'checkbox', checked: true, style: 'margin-right:6px; cursor:pointer;' });
        const tagToggleLabel = el('label', { innerHTML: "Apply 'cable' tag", style: 'cursor:pointer; user-select:none;' });
        tagToggleLabel.onclick = () => { UI.inputs.tagToggle.checked = !UI.inputs.tagToggle.checked; };
        tagToggleWrapper.append(UI.inputs.tagToggle, tagToggleLabel);

        const applyLenBtn = el('button', { innerHTML: 'Apply Length', style: btnStyle + 'background:#007bff; margin-bottom:0;' });
        applyLenBtn.onclick = handleApplyLength;
        
        lengthInputWrapper.append(UI.inputs.length, tagToggleWrapper, applyLenBtn);

        const typeOptions = Object.keys(CONFIG.cableTypes).map(type => el('option', { value: type, innerHTML: type }));
        UI.inputs.type = el('select', { style: inputStyle }, typeOptions);
        
        const applyTypeBtn = el('button', { innerHTML: 'Override Line-Type', style: btnStyle + 'background:#6c757d; margin-bottom:12px;' });
        applyTypeBtn.onclick = handleOverrideType;

        UI.inputs.auditBtn = el('button', { innerHTML: '🔍 Select Unassigned Lines', style: btnStyle + 'background:#dc3545;' });
        UI.inputs.auditBtn.onclick = handleAudit;

        const autoUpdateWrapper = el('div', { style: 'display:flex; align-items:center; justify-content:center; margin-bottom:8px; font-size:12px;' });
        UI.inputs.autoUpdateToggle = el('input', { type: 'checkbox', checked: true, style: 'margin-right:6px; cursor:pointer;' });
        const autoUpdateLabel = el('label', { innerHTML: 'Auto-Update Canvas Table', style: 'cursor:pointer; user-select:none;' });
        
        autoUpdateLabel.onclick = () => {
            UI.inputs.autoUpdateToggle.checked = !UI.inputs.autoUpdateToggle.checked;
            UI.inputs.autoUpdateToggle.dispatchEvent(new Event('change'));
        };
        
        UI.inputs.autoUpdateToggle.onchange = () => {
            if (UI.inputs.autoUpdateToggle.checked) {
                const parent = graph.getDefaultParent();
                if (parent) {
                    const cells = graph.getModel().getChildren(parent);
                    if (cells && cells.some(c => GraphService.getAttr(c, CONFIG.attrs.tableMarker) === 'true')) {
                        isAutoUpdating = true;
                        handleDrawTable(true);
                        isAutoUpdating = false;
                    }
                }
            }
        };

        autoUpdateWrapper.append(UI.inputs.autoUpdateToggle, autoUpdateLabel);

        const drawTableBtn = el('button', { innerHTML: '📋 Insert / Refresh Table', style: btnStyle + 'background:#28a745; margin-bottom:0;' });
        drawTableBtn.onclick = () => handleDrawTable(false); 

        const controlsBlock = el('div', { style: 'flex: 0 0 auto; border-bottom: 2px solid #ddd; padding-bottom: 10px; margin-bottom: 10px;' }, [
            UI.inputs.type, applyTypeBtn, 
            lengthInputWrapper, 
            UI.inputs.auditBtn, autoUpdateWrapper, drawTableBtn
        ]);

        UI.resultsArea = el('div', { style: 'flex: 1 1 auto; overflow-y:auto; padding-right:5px; font-size:12px; line-height:1.4;' });

        const container = el('div', { style: 'display:flex; flex-direction:column; width:100%; height:100%; padding:10px; box-sizing:border-box; background:#f9f9f9; color:#333;' }, [
            controlsBlock, UI.resultsArea
        ]);

        // Updated Window Title to include the shortcut
        UI.window = new mxWindow('Cable Calculator (Ctrl+Shift+C)', container, 100, 100, 260, 580, true, true);
        UI.window.destroyOnClose = false; 
        UI.window.setMaximizable(false);
        UI.window.setResizable(true); 
        UI.window.setScrollable(false); 
        UI.window.setVisible(false);
        
        // Add HTML Title Tooltip to the Window Header
        if (UI.window.title) {
            UI.window.title.setAttribute('title', 'Keyboard Shortcut: Ctrl/Cmd + Shift + C');
        }

        refreshInventoryUI();
    };

    const injectMenu = () => {
        const viewMenu = ui.menus.get('view');
        if (viewMenu) {
            const oldFunct = viewMenu.funct;
            viewMenu.funct = function(menu, parent) {
                oldFunct.apply(this, arguments);
                menu.addSeparator(parent);
                
                // Add the menu item with the shortcut string
                const menuItem = menu.addItem('Cable Length Calculator (Ctrl+Shift+C)', null, () => UI.window.setVisible(!UI.window.isVisible()), parent);
                
                // Add HTML Title Tooltip to the Menu Item
                if (menuItem) {
                    menuItem.setAttribute('title', 'Keyboard Shortcut: Ctrl/Cmd + Shift + C');
                }
            };
        }
    };

    buildInterface();
    injectMenu();

    // ==========================================
    // 8. KEYBOARD SHORTCUTS
    // ==========================================
    document.addEventListener('keydown', (e) => {
        // Look for Ctrl (Windows) or Cmd (Mac) + Shift + C
        if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'c') {
            e.preventDefault(); // Prevent browser tools from opening
            if (UI.window) {
                UI.window.setVisible(!UI.window.isVisible());
            }
        }
    });

});