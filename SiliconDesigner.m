%% ═══════════════════════════════════════════════════════════════════════
%  SiliconDesigner.m — VLSI Layout Design Algorithms
%  A complete MATLAB implementation of silicon chip layout, layer
%  management, design rule checking, cross-section analysis, coordinate
%  transforms, hit-testing, Manhattan wire routing, viewport control,
%  and standard cell library generation.
%
%  Inspired by Bell Labs' Caesar/Magic VLSI layout tools (1970s-80s).
%  All dimensions use lambda (λ) scalable design rules (Mead & Conway).
%
%  Usage:
%    SiliconDesigner          — Run full interactive demo
%    SiliconDesigner('drc')   — Run DRC-only analysis on demo layout
%    SiliconDesigner('xsec')  — Generate cross-section view
% ═══════════════════════════════════════════════════════════════════════

function SiliconDesigner(mode)
    if nargin < 1, mode = 'full'; end

    %% ── Initialize Technology & Layer Definitions ───────────────────
    tech   = init_technology('scmos');
    layers = init_layers();
    rules  = init_design_rules('scmos');
    cells  = init_cell_library();

    %% ── Build Demo Layout ───────────────────────────────────────────
    elements = build_demo_layout(cells);

    %% ── Run Requested Mode ──────────────────────────────────────────
    switch lower(mode)
        case 'full'
            render_layout(elements, layers, tech);
            [errors, warnings] = run_drc(elements, layers, rules);
            print_drc_results(errors, warnings, tech);
            render_cross_section(elements, layers, -3.0);
        case 'drc'
            [errors, warnings] = run_drc(elements, layers, rules);
            print_drc_results(errors, warnings, tech);
        case 'xsec'
            render_cross_section(elements, layers, -3.0);
        otherwise
            error('Unknown mode: %s. Use ''full'', ''drc'', or ''xsec''.', mode);
    end
end

%% ═══════════════════════════════════════════════════════════════════════
%  TECHNOLOGY DEFINITIONS
%  Maps process node names to physical parameters.
%  Lambda (λ) is the fundamental scaling unit — all geometries are
%  expressed as integer multiples of λ. This allows a single layout
%  to target multiple fabrication processes by changing λ.
% ═══════════════════════════════════════════════════════════════════════

function tech = init_technology(process_name)
    tech_db = struct( ...
        'scmos',  struct('lambda_um', 0.3,    'metal_layers', 3,  'name', 'SCMOS (lambda-rules)'), ...
        'n90',    struct('lambda_um', 0.045,  'metal_layers', 6,  'name', '90nm CMOS'), ...
        'n45',    struct('lambda_um', 0.0225, 'metal_layers', 8,  'name', '45nm CMOS'), ...
        'n22',    struct('lambda_um', 0.011,  'metal_layers', 10, 'name', '22nm FinFET'), ...
        'n7',     struct('lambda_um', 0.0035, 'metal_layers', 13, 'name', '7nm FinFET')  ...
    );

    if isfield(tech_db, process_name)
        tech = tech_db.(process_name);
        tech.process = process_name;
    else
        error('Unknown process: %s', process_name);
    end
end

%% ═══════════════════════════════════════════════════════════════════════
%  LAYER DEFINITIONS
%  Each fabrication layer has a unique color, fill pattern, opacity,
%  and z-order (rendering priority). Layers map directly to physical
%  masks used in the photolithographic fabrication process.
%
%  Layer ordering (bottom to top):
%    substrate → wells → diffusion → polysilicon → contacts → metals
% ═══════════════════════════════════════════════════════════════════════

function layers = init_layers()
    layers = struct( ...
        'id',      {}, ...
        'name',    {}, ...
        'color',   {}, ...
        'fill',    {}, ...     % 'solid', 'stripe', 'cross', 'dot'
        'opacity', {}, ...
        'visible', {}, ...
        'zIndex',  {}  ...
    );

    defs = {
        'nwell',   'N-Well',       [0.98 0.75 0.14], 'stripe', 0.35, true, 0;
        'pwell',   'P-Well',       [0.65 0.55 0.98], 'stripe', 0.30, true, 0;
        'active',  'Active',       [0.20 0.83 0.60], 'solid',  0.50, true, 1;
        'ndiff',   'N+ Diffusion', [0.29 0.87 0.50], 'solid',  0.45, true, 2;
        'pdiff',   'P+ Diffusion', [0.96 0.45 0.71], 'solid',  0.45, true, 2;
        'poly',    'Polysilicon',  [0.97 0.44 0.44], 'solid',  0.55, true, 3;
        'contact', 'Contact/Via',  [0.58 0.64 0.72], 'cross',  0.70, true, 4;
        'metal1',  'Metal 1',      [0.38 0.65 0.98], 'solid',  0.50, true, 5;
        'via1',    'Via 1',        [0.75 0.52 0.99], 'dot',    0.70, true, 6;
        'metal2',  'Metal 2',      [0.75 0.52 0.99], 'solid',  0.45, true, 7;
        'via2',    'Via 2',        [0.98 0.75 0.14], 'dot',    0.70, true, 8;
        'metal3',  'Metal 3',      [0.98 0.57 0.24], 'solid',  0.40, true, 9;
    };

    for i = 1:size(defs, 1)
        layers(i).id      = defs{i, 1};
        layers(i).name    = defs{i, 2};
        layers(i).color   = defs{i, 3};
        layers(i).fill    = defs{i, 4};
        layers(i).opacity = defs{i, 5};
        layers(i).visible = defs{i, 6};
        layers(i).zIndex  = defs{i, 7};
    end
end

%% ═══════════════════════════════════════════════════════════════════════
%  DESIGN RULE DEFINITIONS (SCMOS Lambda Rules)
%  Design rules constrain the minimum geometry dimensions to ensure
%  manufacturability. They are specified in lambda units so they scale
%  with the technology node.
%
%  Key rule categories:
%    minWidth   — smallest allowed feature width per layer
%    minSpacing — smallest allowed gap between same-layer features
%    minOverlap — minimum extension of one layer beyond another
% ═══════════════════════════════════════════════════════════════════════

function rules = init_design_rules(~)
    rules.minWidth = struct( ...
        'nwell', 10, 'pwell', 10, ...
        'active', 3, 'ndiff', 3, 'pdiff', 3, ...
        'poly', 2, 'contact', 2, ...
        'metal1', 3, 'metal2', 3, 'metal3', 3, ...
        'via1', 2, 'via2', 2 ...
    );

    rules.minSpacing = struct( ...
        'nwell', 9, 'pwell', 9, ...
        'active', 3, 'ndiff', 3, 'pdiff', 3, ...
        'poly', 2, 'contact', 2, ...
        'metal1', 3, 'metal2', 3, 'metal3', 4, ...
        'via1', 3, 'via2', 3 ...
    );

    rules.minOverlap.contact.metal1 = 1;
    rules.minOverlap.contact.poly   = 1.5;
    rules.minOverlap.contact.active = 1.5;
end

%% ═══════════════════════════════════════════════════════════════════════
%  STANDARD CELL LIBRARY
%  Pre-designed CMOS logic gates with transistor-level layout geometry.
%  Each cell contains sub-elements positioned relative to the cell origin.
%
%  Cell anatomy (CMOS):
%    - N-Well region houses PMOS transistors (top half)
%    - P-substrate houses NMOS transistors (bottom half)
%    - Polysilicon gates span both regions
%    - Metal1 connects source/drain through contacts
%    - VDD rail at top, GND rail at bottom
% ═══════════════════════════════════════════════════════════════════════

function cells = init_cell_library()

    % ── CMOS Inverter ────────────────────────────────────────────────
    cells.inv.name = 'INV';
    cells.inv.desc = 'CMOS Inverter';
    cells.inv.w = 16;
    cells.inv.h = 24;
    cells.inv.pins = struct( ...
        'name', {'A','Y','VDD','GND'}, ...
        'x',    {0, 16, 8, 8}, ...
        'y',    {12, 12, 0, 24}, ...
        'layer', {'metal1','metal1','metal1','metal1'} ...
    );
    cells.inv.sub = {
        % type      layer      x   y   w   h
        'rect',    'nwell',    0,  0,  16, 12;    % N-Well for PMOS
        'rect',    'pdiff',    3,  2,  10, 8;     % PMOS diffusion
        'rect',    'ndiff',    3,  14, 10, 8;     % NMOS diffusion
        'rect',    'poly',     6,  1,  3,  22;    % Gate
        'rect',    'metal1',   0,  0,  16, 2;     % VDD rail
        'rect',    'metal1',   0,  22, 16, 2;     % GND rail
        'rect',    'metal1',   12, 4,  3,  16;    % Output
        'rect',    'contact',  12, 4,  2,  2;     % Contacts
        'rect',    'contact',  12, 18, 2,  2;
        'rect',    'contact',  4,  4,  2,  2;
        'rect',    'contact',  4,  18, 2,  2;
    };

    % ── 2-Input NAND Gate ────────────────────────────────────────────
    cells.nand2.name = 'NAND2';
    cells.nand2.desc = '2-Input NAND Gate';
    cells.nand2.w = 24;
    cells.nand2.h = 24;
    cells.nand2.pins = struct( ...
        'name', {'A','B','Y','VDD','GND'}, ...
        'x',    {0, 0, 24, 12, 12}, ...
        'y',    {8, 16, 12, 0, 24}, ...
        'layer', {'metal1','metal1','metal1','metal1','metal1'} ...
    );
    cells.nand2.sub = {
        'rect', 'nwell',   0,  0,  24, 12;
        'rect', 'pdiff',   3,  2,  8,  8;     % Parallel PMOS 1
        'rect', 'pdiff',   13, 2,  8,  8;     % Parallel PMOS 2
        'rect', 'ndiff',   5,  14, 14, 8;     % Series NMOS
        'rect', 'poly',    6,  1,  2,  22;    % Gate A
        'rect', 'poly',    16, 1,  2,  22;    % Gate B
        'rect', 'metal1',  0,  0,  24, 2;     % VDD
        'rect', 'metal1',  0,  22, 24, 2;     % GND
        'rect', 'metal1',  20, 4,  3,  14;    % Output
        'rect', 'contact', 4,  4,  2,  2;
        'rect', 'contact', 14, 4,  2,  2;
        'rect', 'contact', 8,  16, 2,  2;
        'rect', 'contact', 20, 4,  2,  2;
        'rect', 'contact', 20, 18, 2,  2;
    };

    % ── 2-Input NOR Gate ─────────────────────────────────────────────
    cells.nor2.name = 'NOR2';
    cells.nor2.desc = '2-Input NOR Gate';
    cells.nor2.w = 24;
    cells.nor2.h = 24;
    cells.nor2.pins = struct( ...
        'name', {'A','B','Y','VDD','GND'}, ...
        'x',    {0, 0, 24, 12, 12}, ...
        'y',    {8, 16, 12, 0, 24}, ...
        'layer', {'metal1','metal1','metal1','metal1','metal1'} ...
    );
    cells.nor2.sub = {
        'rect', 'nwell',   0,  0,  24, 12;
        'rect', 'pdiff',   5,  2,  14, 8;     % Series PMOS
        'rect', 'ndiff',   3,  14, 8,  8;     % Parallel NMOS 1
        'rect', 'ndiff',   13, 14, 8,  8;     % Parallel NMOS 2
        'rect', 'poly',    6,  1,  2,  22;
        'rect', 'poly',    16, 1,  2,  22;
        'rect', 'metal1',  0,  0,  24, 2;
        'rect', 'metal1',  0,  22, 24, 2;
        'rect', 'metal1',  20, 4,  3,  14;
        'rect', 'contact', 4,  16, 2,  2;
        'rect', 'contact', 14, 16, 2,  2;
        'rect', 'contact', 8,  4,  2,  2;
        'rect', 'contact', 20, 4,  2,  2;
        'rect', 'contact', 20, 18, 2,  2;
    };

    % ── D Flip-Flop ──────────────────────────────────────────────────
    cells.dff.name = 'DFF';
    cells.dff.desc = 'D Flip-Flop (Master-Slave)';
    cells.dff.w = 48;
    cells.dff.h = 28;
    cells.dff.pins = struct( ...
        'name', {'D','CLK','Q','VDD','GND'}, ...
        'x',    {0, 0, 48, 24, 24}, ...
        'y',    {14, 22, 14, 0, 28}, ...
        'layer', {'metal1','metal1','metal1','metal1','metal1'} ...
    );
    cells.dff.sub = {
        'rect', 'nwell',   0,  0,  48, 14;
        'rect', 'pdiff',   3,  2,  8,  10;
        'rect', 'pdiff',   13, 2,  8,  10;
        'rect', 'pdiff',   27, 2,  8,  10;
        'rect', 'pdiff',   37, 2,  8,  10;
        'rect', 'ndiff',   3,  16, 8,  10;
        'rect', 'ndiff',   13, 16, 8,  10;
        'rect', 'ndiff',   27, 16, 8,  10;
        'rect', 'ndiff',   37, 16, 8,  10;
        'rect', 'poly',    5,  1,  2,  26;
        'rect', 'poly',    15, 1,  2,  26;
        'rect', 'poly',    29, 1,  2,  26;
        'rect', 'poly',    39, 1,  2,  26;
        'rect', 'metal1',  0,  0,  48, 2;
        'rect', 'metal1',  0,  26, 48, 2;
        'rect', 'metal1',  20, 5,  8,  3;
        'rect', 'metal1',  20, 20, 8,  3;
        'rect', 'metal1',  44, 5,  3,  18;
        'rect', 'metal2',  1,  13, 46, 2;     % Clock routing
        'rect', 'contact', 10, 4,  2,  2;
        'rect', 'contact', 10, 20, 2,  2;
        'rect', 'contact', 20, 5,  2,  2;
        'rect', 'contact', 34, 4,  2,  2;
        'rect', 'contact', 34, 20, 2,  2;
        'rect', 'contact', 44, 5,  2,  2;
        'rect', 'contact', 44, 21, 2,  2;
    };
end

%% ═══════════════════════════════════════════════════════════════════════
%  ELEMENT CREATION FUNCTIONS
%  Elements are the atomic units of a layout. Each element is a struct
%  with type-specific geometry fields. These functions provide a clean
%  API for constructing layout elements programmatically.
% ═══════════════════════════════════════════════════════════════════════

function el = make_rect(id, layer, x, y, w, h)
    el.id    = id;
    el.type  = 'rect';
    el.layer = layer;
    el.x = x;  el.y = y;
    el.w = w;  el.h = h;
end

function el = make_wire(id, layer, points_xy, width)
    el.id     = id;
    el.type   = 'wire';
    el.layer  = layer;
    el.points = points_xy;   % Nx2 matrix [x1 y1; x2 y2; ...]
    el.width  = width;
end

function el = make_via(id, layer, x, y, sz)
    el.id    = id;
    el.type  = 'via';
    el.layer = layer;
    el.x = x;  el.y = y;
    el.size = sz;
end

function el = make_label(id, layer, x, y, text)
    el.id    = id;
    el.type  = 'label';
    el.layer = layer;
    el.x = x;  el.y = y;
    el.text = text;
end

function el = make_cell(id, cell_def, x, y)
    el.id       = id;
    el.type     = 'cell';
    el.layer    = 'metal1';
    el.x = x;  el.y = y;
    el.w = cell_def.w;
    el.h = cell_def.h;
    el.cellName = cell_def.name;
    el.sub      = cell_def.sub;
    el.pins     = cell_def.pins;
end

%% ═══════════════════════════════════════════════════════════════════════
%  COORDINATE TRANSFORM ALGORITHMS
%  Two coordinate systems:
%    World space  — lambda units, origin at (0,0), Y-down
%    Screen space — pixel units, origin at top-left of viewport
%
%  The transform uses offset (pan) and zoom (scale) parameters:
%    screen = world * zoom * gridPixels + offset
%    world  = (screen - offset) / (zoom * gridPixels)
% ═══════════════════════════════════════════════════════════════════════

function [sx, sy] = world_to_screen(wx, wy, offsetX, offsetY, zoom, gridPx)
    sx = wx .* zoom .* gridPx + offsetX;
    sy = wy .* zoom .* gridPx + offsetY;
end

function [wx, wy] = screen_to_world(sx, sy, offsetX, offsetY, zoom, gridPx)
    wx = (sx - offsetX) ./ (zoom .* gridPx);
    wy = (sy - offsetY) ./ (zoom .* gridPx);
end

function val = snap_to_grid(val, gridSize)
    val = round(val ./ gridSize) .* gridSize;
end

%% ═══════════════════════════════════════════════════════════════════════
%  ZOOM-AT-POINT ALGORITHM
%  Zooms the viewport such that the point under the cursor remains
%  stationary. This requires adjusting the pan offset to compensate
%  for the scale change around the focal point.
%
%  Algorithm:
%    1. Record old zoom level
%    2. Compute new zoom = old_zoom * factor (clamped to [0.1, 20])
%    3. Compute scale ratio = new_zoom / old_zoom
%    4. Adjust offset: new_offset = focal - (focal - old_offset) * ratio
%       This keeps the world point under the focal pixel fixed.
% ═══════════════════════════════════════════════════════════════════════

function [zoom, offsetX, offsetY] = zoom_at_point(sx, sy, factor, ...
                                                   zoom, offsetX, offsetY)
    old_zoom = zoom;
    zoom = max(0.1, min(20, zoom * factor));
    ratio = zoom / old_zoom;
    offsetX = sx - (sx - offsetX) * ratio;
    offsetY = sy - (sy - offsetY) * ratio;
end

%% ═══════════════════════════════════════════════════════════════════════
%  FIT-VIEW ALGORITHM
%  Computes zoom and offset to fit all design elements within the
%  viewport with padding. Finds the axis-aligned bounding box (AABB)
%  of all elements, then computes the optimal zoom to fill the viewport.
% ═══════════════════════════════════════════════════════════════════════

function [zoom, offsetX, offsetY] = fit_view(elements, canvasW, canvasH, gridPx)
    if isempty(elements)
        zoom = 1; offsetX = canvasW/2; offsetY = canvasH/2;
        return;
    end

    % Compute AABB of all elements
    [minX, minY, maxX, maxY] = compute_bounds(elements);

    padding  = 10;  % lambda units
    designW  = (maxX - minX) + padding * 2;
    designH  = (maxY - minY) + padding * 2;

    scaleX = canvasW / (designW * gridPx);
    scaleY = canvasH / (designH * gridPx);
    zoom   = min([scaleX, scaleY, 4]);

    cx = (minX + maxX) / 2;
    cy = (minY + maxY) / 2;
    offsetX = canvasW / 2 - cx * zoom * gridPx;
    offsetY = canvasH / 2 - cy * zoom * gridPx;
end

function [minX, minY, maxX, maxY] = compute_bounds(elements)
    minX = inf; minY = inf; maxX = -inf; maxY = -inf;
    for i = 1:numel(elements)
        el = elements(i);
        switch el.type
            case {'rect', 'cell'}
                minX = min(minX, el.x);
                minY = min(minY, el.y);
                maxX = max(maxX, el.x + el.w);
                maxY = max(maxY, el.y + el.h);
            case 'via'
                minX = min(minX, el.x - 1);
                minY = min(minY, el.y - 1);
                maxX = max(maxX, el.x + 1);
                maxY = max(maxY, el.y + 1);
            case 'wire'
                pts = el.points;
                minX = min(minX, min(pts(:,1)));
                minY = min(minY, min(pts(:,2)));
                maxX = max(maxX, max(pts(:,1)));
                maxY = max(maxY, max(pts(:,2)));
        end
    end
end

%% ═══════════════════════════════════════════════════════════════════════
%  HIT-TESTING ALGORITHMS
%  Determine which layout element (if any) is at a given world point.
%  Elements are tested in reverse z-order (top layer first) so that
%  visually topmost elements are selected first.
%
%  Geometry tests:
%    rect/cell — point-in-AABB
%    wire      — point-in-expanded-segment-AABB (segment bounding box
%                expanded by half the wire width + tolerance)
%    via       — point-in-square centered on via position
%    label     — approximate text bounding box
% ═══════════════════════════════════════════════════════════════════════

function idx = hit_test(wx, wy, elements, layers)
    % Sort by z-index descending (top layer tested first)
    z_vals = zeros(numel(elements), 1);
    for i = 1:numel(elements)
        li = find_layer(elements(i).layer, layers);
        if ~isempty(li), z_vals(i) = layers(li).zIndex; end
    end
    [~, order] = sort(z_vals, 'descend');

    idx = [];
    for k = 1:numel(order)
        i = order(k);
        el = elements(i);
        li = find_layer(el.layer, layers);
        if ~isempty(li) && ~layers(li).visible, continue; end

        switch el.type
            case {'rect', 'cell'}
                % Point-in-AABB test
                if wx >= el.x && wx <= el.x + el.w && ...
                   wy >= el.y && wy <= el.y + el.h
                    idx = i; return;
                end

            case 'wire'
                % Test each segment's expanded bounding box
                pts = el.points;
                hw = (el.width / 2) + 0.5;  % half-width + tolerance
                for s = 1:size(pts,1)-1
                    segMinX = min(pts(s,1), pts(s+1,1)) - hw;
                    segMaxX = max(pts(s,1), pts(s+1,1)) + hw;
                    segMinY = min(pts(s,2), pts(s+1,2)) - hw;
                    segMaxY = max(pts(s,2), pts(s+1,2)) + hw;
                    if wx >= segMinX && wx <= segMaxX && ...
                       wy >= segMinY && wy <= segMaxY
                        idx = i; return;
                    end
                end

            case 'via'
                halfSz = (el.size / 2) + 0.5;
                if wx >= el.x - halfSz && wx <= el.x + halfSz && ...
                   wy >= el.y - halfSz && wy <= el.y + halfSz
                    idx = i; return;
                end

            case 'label'
                textLen = numel(el.text) * 0.8;
                if wx >= el.x && wx <= el.x + textLen && ...
                   wy >= el.y - 1 && wy <= el.y + 1
                    idx = i; return;
                end
        end
    end
end

%% ═══════════════════════════════════════════════════════════════════════
%  REGION HIT-TEST (Box Selection)
%  Find all elements fully contained within a rectangular region.
%  Used for drag-selection (rubber-band box).
% ═══════════════════════════════════════════════════════════════════════

function indices = hit_test_region(x1, y1, x2, y2, elements)
    rMinX = min(x1, x2); rMaxX = max(x1, x2);
    rMinY = min(y1, y2); rMaxY = max(y1, y2);
    indices = [];

    for i = 1:numel(elements)
        el = elements(i);
        switch el.type
            case {'rect', 'cell'}
                if el.x >= rMinX && (el.x + el.w) <= rMaxX && ...
                   el.y >= rMinY && (el.y + el.h) <= rMaxY
                    indices(end+1) = i; %#ok<AGROW>
                end
            case 'via'
                if el.x >= rMinX && el.x <= rMaxX && ...
                   el.y >= rMinY && el.y <= rMaxY
                    indices(end+1) = i; %#ok<AGROW>
                end
        end
    end
end

%% ═══════════════════════════════════════════════════════════════════════
%  MANHATTAN WIRE ROUTING ALGORITHM
%  Routes a wire between two points using only horizontal and vertical
%  segments (Manhattan geometry), as required by IC fabrication.
%
%  Algorithm:
%    Given start (x1,y1) and end (x2,y2):
%    1. Compute dx = |x2-x1|, dy = |y2-y1|
%    2. If dx > dy: route horizontal first, then vertical (L-route)
%    3. If dy >= dx: route vertical first, then horizontal
%    4. Result is a 3-point path with one bend
%
%  For multi-segment routing, the algorithm is applied iteratively
%  between consecutive user-clicked waypoints.
% ═══════════════════════════════════════════════════════════════════════

function points = manhattan_route(x1, y1, x2, y2)
    dx = abs(x2 - x1);
    dy = abs(y2 - y1);

    if dx > dy
        % Horizontal first, then vertical
        midX = x2;
        midY = y1;
    else
        % Vertical first, then horizontal
        midX = x1;
        midY = y2;
    end

    points = [x1, y1; midX, midY; x2, y2];

    % Remove collinear duplicate points
    keep = true(size(points, 1), 1);
    for i = 2:size(points, 1)
        if all(points(i,:) == points(i-1,:))
            keep(i) = false;
        end
    end
    points = points(keep, :);
end

%% ═══════════════════════════════════════════════════════════════════════
%  DESIGN RULE CHECK (DRC) ALGORITHM
%  Validates layout geometry against fabrication design rules.
%
%  Checks performed:
%  1. Minimum Width — each rectangle must meet layer's minimum width
%     in both X and Y dimensions.
%
%  2. Minimum Spacing — for all pairs of rectangles on the same layer,
%     compute the edge-to-edge spacing. If they don't overlap and the
%     spacing is less than the minimum, flag a violation.
%
%  Spacing computation:
%    - Check X separation: if A is fully left of B, gap = B.x - (A.x+A.w)
%    - Check Y separation: if A is fully above B, gap = B.y - (A.y+A.h)
%    - Effective spacing = min(gapX, gapY)
%    - Skip if rectangles actually overlap (spacing = 0, different rule)
%
%  Complexity: O(n) for width checks, O(n^2) per layer for spacing.
%  Production tools use spatial indexing (R-trees) for large designs.
% ═══════════════════════════════════════════════════════════════════════

function [errors, warnings] = run_drc(elements, layers, rules)
    errors   = {};
    warnings = {};

    % ── Pass 1: Minimum Width Check ──────────────────────────────────
    for i = 1:numel(elements)
        el = elements(i);
        if ~strcmp(el.type, 'rect'), continue; end

        if isfield(rules.minWidth, el.layer)
            minW = rules.minWidth.(el.layer);

            if el.w < minW
                errors{end+1} = sprintf( ...
                    '[Min Width] %s rect width %.1f lambda < minimum %d lambda (id: %s)', ...
                    el.layer, el.w, minW, el.id); %#ok<AGROW>
            end
            if el.h < minW
                errors{end+1} = sprintf( ...
                    '[Min Width] %s rect height %.1f lambda < minimum %d lambda (id: %s)', ...
                    el.layer, el.h, minW, el.id); %#ok<AGROW>
            end
        end
    end

    % ── Pass 2: Minimum Spacing Check ────────────────────────────────
    % Group rectangles by layer
    layer_ids = unique({layers.id});
    for li = 1:numel(layer_ids)
        layerId = layer_ids{li};
        if ~isfield(rules.minSpacing, layerId), continue; end
        minS = rules.minSpacing.(layerId);

        % Collect all rects on this layer
        rects = [];
        for i = 1:numel(elements)
            if strcmp(elements(i).type, 'rect') && strcmp(elements(i).layer, layerId)
                rects = [rects, elements(i)]; %#ok<AGROW>
            end
        end

        % Pairwise spacing check (O(n^2) per layer)
        for i = 1:numel(rects)
            a = rects(i);
            for j = (i+1):numel(rects)
                b = rects(j);

                % Check for overlap — if overlapping, skip
                overlapX = (a.x < b.x + b.w) && (a.x + a.w > b.x);
                overlapY = (a.y < b.y + b.h) && (a.y + a.h > b.y);
                if overlapX && overlapY, continue; end

                % Compute edge-to-edge spacing
                spacingX = inf;
                spacingY = inf;

                if a.x + a.w <= b.x
                    spacingX = b.x - (a.x + a.w);
                elseif b.x + b.w <= a.x
                    spacingX = a.x - (b.x + b.w);
                end

                if a.y + a.h <= b.y
                    spacingY = b.y - (a.y + a.h);
                elseif b.y + b.h <= a.y
                    spacingY = a.y - (b.y + b.h);
                end

                spacing = min(spacingX, spacingY);

                if spacing < minS && ~isinf(spacing)
                    warnings{end+1} = sprintf( ...
                        '[Min Spacing] %s spacing %.1f lambda < minimum %d lambda (%s, %s)', ...
                        layerId, spacing, minS, a.id, b.id); %#ok<AGROW>
                end
            end
        end
    end
end

%% ═══════════════════════════════════════════════════════════════════════
%  CROSS-SECTION ALGORITHM
%  Generates a vertical cross-section view at a given Y coordinate.
%  This simulates slicing through the silicon die to reveal the
%  physical layer stack.
%
%  Algorithm:
%    1. Filter elements whose Y-range intersects the slice Y coordinate
%    2. Map each element's layer to a physical height in the stack
%    3. Render substrate, oxide, and each intersecting layer region
%
%  Physical layer stack (bottom to top):
%    P-type Si substrate → N/P wells → diffusions → oxide →
%    polysilicon → contacts → metal1 → via1 → metal2 → ...
% ═══════════════════════════════════════════════════════════════════════

function render_cross_section(elements, layers, y_slice)
    figure('Name', 'Cross-Section View', 'NumberTitle', 'off', ...
           'Color', [0.06 0.06 0.14], 'Position', [200 200 800 400]);
    hold on; axis equal; axis off;

    % Physical stack height mapping (normalized 0=top, 1=bottom)
    stack = struct( ...
        'nwell',   struct('top', 0.50, 'h', 0.15), ...
        'pwell',   struct('top', 0.50, 'h', 0.15), ...
        'active',  struct('top', 0.48, 'h', 0.08), ...
        'ndiff',   struct('top', 0.45, 'h', 0.10), ...
        'pdiff',   struct('top', 0.45, 'h', 0.10), ...
        'poly',    struct('top', 0.35, 'h', 0.06), ...
        'contact', struct('top', 0.27, 'h', 0.08), ...
        'metal1',  struct('top', 0.22, 'h', 0.06), ...
        'via1',    struct('top', 0.17, 'h', 0.05), ...
        'metal2',  struct('top', 0.12, 'h', 0.06), ...
        'via2',    struct('top', 0.08, 'h', 0.04), ...
        'metal3',  struct('top', 0.04, 'h', 0.05)  ...
    );

    canvas_h = 10;  % Normalized canvas height

    % ── Draw substrate ───────────────────────────────────────────────
    fill([-100 200 200 -100], ...
         -[0.6 0.6 1.0 1.0] * canvas_h, ...
         [0.42 0.30 0.16], 'EdgeColor', 'none');
    text(-90, -0.85 * canvas_h, 'P-type Silicon Substrate', ...
         'Color', [0.83 0.63 0.42], 'FontSize', 9, 'FontName', 'Consolas');

    % ── Draw oxide ───────────────────────────────────────────────────
    fill([-100 200 200 -100], ...
         -[0.35 0.35 0.60 0.60] * canvas_h, ...
         [0.56 0.79 0.90], 'FaceAlpha', 0.2, 'EdgeColor', 'none');
    text(-90, -0.47 * canvas_h, 'SiO_2', ...
         'Color', [0.56 0.79 0.90], 'FontSize', 9, 'FontName', 'Consolas');

    % ── Find intersecting elements ───────────────────────────────────
    intersecting = [];
    for i = 1:numel(elements)
        el = elements(i);
        if ismember(el.type, {'rect', 'cell'})
            if el.y <= y_slice && (el.y + el.h) >= y_slice
                intersecting = [intersecting, el]; %#ok<AGROW>
            end
        end
    end

    if isempty(intersecting)
        text(0, -0.5 * canvas_h, ...
             sprintf('No elements at Y = %.1f lambda', y_slice), ...
             'Color', [0.4 0.46 0.54], 'FontSize', 12, ...
             'HorizontalAlignment', 'center');
        title(sprintf('Cross-Section at Y = %.1f\\lambda', y_slice), ...
              'Color', 'w', 'FontSize', 12);
        return;
    end

    % ── Sort by z-index and render ───────────────────────────────────
    z_vals = zeros(numel(intersecting), 1);
    for i = 1:numel(intersecting)
        li = find_layer(intersecting(i).layer, layers);
        if ~isempty(li), z_vals(i) = layers(li).zIndex; end
    end
    [~, order] = sort(z_vals);

    for k = 1:numel(order)
        el = intersecting(order(k));
        li = find_layer(el.layer, layers);
        if isempty(li), continue; end
        if ~isfield(stack, el.layer), continue; end

        ldef = layers(li);
        sdef = stack.(el.layer);

        % Map X positions directly, Y from stack definition
        rx = el.x;
        rw = el.w;
        ry = sdef.top * canvas_h;
        rh = sdef.h * canvas_h;

        fill([rx, rx+rw, rx+rw, rx], ...
             -[sdef.top, sdef.top, sdef.top+sdef.h, sdef.top+sdef.h] * canvas_h, ...
             ldef.color, 'FaceAlpha', 0.7, 'EdgeColor', ldef.color, 'LineWidth', 1);

        if rw > 3
            text(rx + 0.5, -(sdef.top + sdef.h - 0.01) * canvas_h, ...
                 ldef.name, 'Color', 'w', 'FontSize', 7, 'FontName', 'Consolas');
        end
    end

    title(sprintf('Cross-Section at Y = %.1f\\lambda', y_slice), ...
          'Color', 'w', 'FontSize', 12);
    set(gca, 'Color', [0.06 0.06 0.14]);
end

%% ═══════════════════════════════════════════════════════════════════════
%  LAYOUT RENDERING ALGORITHM
%  Renders the complete layout using MATLAB figure/patch graphics.
%  Each element is drawn as a colored rectangle with layer-specific
%  fill patterns (simulated via FaceAlpha and edge styling).
%
%  Rendering order follows z-index: lower layers drawn first so that
%  upper layers (metals) appear on top — matching physical reality.
% ═══════════════════════════════════════════════════════════════════════

function render_layout(elements, layers, tech)
    figure('Name', sprintf('SiliconDesigner — %s', tech.name), ...
           'NumberTitle', 'off', 'Color', [0.10 0.10 0.18], ...
           'Position', [100 100 1000 700]);
    hold on; axis equal; grid on;
    set(gca, 'Color', [0.10 0.10 0.18], ...
             'GridColor', [0.15 0.15 0.28], 'GridAlpha', 0.5, ...
             'XColor', [0.4 0.4 0.6], 'YColor', [0.4 0.4 0.6]);
    xlabel('X (\lambda)', 'Color', [0.6 0.6 0.8]);
    ylabel('Y (\lambda)', 'Color', [0.6 0.6 0.8]);
    title(sprintf('VLSI Layout — %s (\\lambda = %.4f \\mum)', ...
          tech.name, tech.lambda_um), 'Color', 'w', 'FontSize', 13);

    % Sort elements by z-index (draw bottom layers first)
    z_vals = zeros(numel(elements), 1);
    for i = 1:numel(elements)
        li = find_layer(elements(i).layer, layers);
        if ~isempty(li), z_vals(i) = layers(li).zIndex; end
    end
    [~, order] = sort(z_vals);

    for k = 1:numel(order)
        el = elements(order(k));
        li = find_layer(el.layer, layers);
        if isempty(li), continue; end
        ldef = layers(li);
        if ~ldef.visible, continue; end

        switch el.type
            case 'rect'
                draw_rect(el, ldef);

            case 'cell'
                draw_cell(el, ldef, layers);

            case 'wire'
                draw_wire(el, ldef);

            case 'via'
                draw_via(el, ldef);

            case 'label'
                text(el.x, -el.y, el.text, ...
                     'Color', [0.89 0.91 0.94], 'FontSize', 8, ...
                     'FontName', 'Consolas', 'FontWeight', 'bold');
        end
    end

    % Draw origin crosshair
    plot([0 0], ylim, '--', 'Color', [0.3 0.43 0.93 0.3], 'LineWidth', 0.5);
    plot(xlim, [0 0], '--', 'Color', [0.3 0.43 0.93 0.3], 'LineWidth', 0.5);

    % Build legend from visible layers
    build_layer_legend(layers);

    set(gca, 'YDir', 'reverse');  % Y-down convention (IC layout standard)
end

function draw_rect(el, ldef)
    rx = el.x; ry = el.y; rw = el.w; rh = el.h;
    fill([rx rx+rw rx+rw rx], [ry ry ry+rh ry+rh], ...
         ldef.color, 'FaceAlpha', ldef.opacity, ...
         'EdgeColor', ldef.color, 'LineWidth', 1);
end

function draw_cell(el, ~, layers)
    % Draw sub-elements offset by cell position
    if isfield(el, 'sub') && ~isempty(el.sub)
        for s = 1:size(el.sub, 1)
            subType  = el.sub{s, 1};
            subLayer = el.sub{s, 2};
            sx = el.x + el.sub{s, 3};
            sy = el.y + el.sub{s, 4};
            sw = el.sub{s, 5};
            sh = el.sub{s, 6};

            li = find_layer(subLayer, layers);
            if isempty(li), continue; end
            ldef = layers(li);
            if ~ldef.visible, continue; end

            if strcmp(subType, 'rect')
                fill([sx sx+sw sx+sw sx], [sy sy sy+sh sy+sh], ...
                     ldef.color, 'FaceAlpha', ldef.opacity, ...
                     'EdgeColor', ldef.color, 'LineWidth', 0.5);
            end
        end
    end

    % Cell bounding box (dashed)
    rx = el.x; ry = el.y;
    rectangle('Position', [rx ry el.w el.h], ...
              'EdgeColor', [0.65 0.71 0.98 0.3], ...
              'LineStyle', '--', 'LineWidth', 0.5);

    % Cell name label
    text(rx + 1, ry + 2, el.cellName, ...
         'Color', [0.65 0.71 0.98], 'FontSize', 7, 'FontWeight', 'bold');
end

function draw_wire(el, ldef)
    pts = el.points;
    plot(pts(:,1), pts(:,2), '-', ...
         'Color', [ldef.color, ldef.opacity], ...
         'LineWidth', max(1, el.width));
end

function draw_via(el, ldef)
    s = el.size;
    fill([el.x-s/2, el.x+s/2, el.x+s/2, el.x-s/2], ...
         [el.y-s/2, el.y-s/2, el.y+s/2, el.y+s/2], ...
         ldef.color, 'FaceAlpha', ldef.opacity, ...
         'EdgeColor', ldef.color, 'LineWidth', 1);
    % Cross mark
    plot([el.x-s/4, el.x+s/4], [el.y-s/4, el.y+s/4], 'k-', 'LineWidth', 1);
    plot([el.x+s/4, el.x-s/4], [el.y-s/4, el.y+s/4], 'k-', 'LineWidth', 1);
end

function build_layer_legend(layers)
    entries = {}; colors = [];
    for i = 1:numel(layers)
        if layers(i).visible
            entries{end+1} = layers(i).name; %#ok<AGROW>
            colors = [colors; layers(i).color]; %#ok<AGROW>
        end
    end
    % Create invisible plot objects for legend
    h = gobjects(numel(entries), 1);
    for i = 1:numel(entries)
        h(i) = plot(NaN, NaN, 's', 'MarkerFaceColor', colors(i,:), ...
                    'MarkerEdgeColor', colors(i,:), 'MarkerSize', 8);
    end
    legend(h, entries, 'TextColor', [0.7 0.7 0.85], ...
           'Color', [0.12 0.12 0.22], 'EdgeColor', [0.25 0.25 0.45], ...
           'Location', 'eastoutside', 'FontSize', 8);
end

%% ═══════════════════════════════════════════════════════════════════════
%  MINIMAP (OVERVIEW) ALGORITHM
%  Generates a scaled-down overview of the entire design with a
%  viewport indicator rectangle showing the current view.
%
%  Algorithm:
%    1. Compute AABB of all elements
%    2. Compute uniform scale to fit into minimap dimensions
%    3. Render each element as a simple filled rectangle
%    4. Overlay current viewport bounds as a highlight rectangle
% ═══════════════════════════════════════════════════════════════════════

function render_minimap(elements, layers, viewport, minimap_size)
    [minX, minY, maxX, maxY] = compute_bounds(elements);
    padding = 5;
    designW = maxX - minX + padding * 2;
    designH = maxY - minY + padding * 2;

    scaleX = minimap_size(1) / designW;
    scaleY = minimap_size(2) / designH;
    scale  = min(scaleX, scaleY);

    ox = (minimap_size(1) - designW * scale) / 2 - (minX - padding) * scale;
    oy = (minimap_size(2) - designH * scale) / 2 - (minY - padding) * scale;

    for i = 1:numel(elements)
        el = elements(i);
        li = find_layer(el.layer, layers);
        if isempty(li) || ~layers(li).visible, continue; end

        switch el.type
            case {'rect', 'cell'}
                rectangle('Position', [el.x*scale+ox, el.y*scale+oy, ...
                           el.w*scale, el.h*scale], ...
                          'FaceColor', [layers(li).color, 0.7], ...
                          'EdgeColor', 'none');
            case 'via'
                rectangle('Position', [(el.x-1)*scale+ox, (el.y-1)*scale+oy, ...
                           2*scale, 2*scale], ...
                          'FaceColor', [layers(li).color, 0.7], ...
                          'EdgeColor', 'none');
        end
    end

    % Viewport indicator
    vx = viewport.x * scale + ox;
    vy = viewport.y * scale + oy;
    vw = viewport.w * scale;
    vh = viewport.h * scale;
    rectangle('Position', [vx, vy, vw, vh], ...
              'EdgeColor', [0.98 0.75 0.14], 'LineWidth', 1.5);
end

%% ═══════════════════════════════════════════════════════════════════════
%  UTILITY FUNCTIONS
% ═══════════════════════════════════════════════════════════════════════

function idx = find_layer(layer_id, layers)
    idx = [];
    for i = 1:numel(layers)
        if strcmp(layers(i).id, layer_id)
            idx = i; return;
        end
    end
end

function print_drc_results(errors, warnings, tech)
    fprintf('\n');
    fprintf('══════════════════════════════════════════════════\n');
    fprintf('  Design Rule Check — %s\n', tech.name);
    fprintf('══════════════════════════════════════════════════\n');
    fprintf('  %d error(s), %d warning(s)\n\n', ...
            numel(errors), numel(warnings));

    if isempty(errors) && isempty(warnings)
        fprintf('  ✓ All design rules pass! No violations found.\n');
    end

    for i = 1:numel(errors)
        fprintf('  ✕ ERROR:   %s\n', errors{i});
    end
    for i = 1:numel(warnings)
        fprintf('  ⚠ WARNING: %s\n', warnings{i});
    end

    fprintf('══════════════════════════════════════════════════\n\n');
end

%% ═══════════════════════════════════════════════════════════════════════
%  DEMO LAYOUT BUILDER
%  Constructs a sample layout with standard cells, interconnect,
%  power buses, vias, and labels for demonstration/testing.
% ═══════════════════════════════════════════════════════════════════════

function elements = build_demo_layout(cells)
    elements = [];
    n = 0;

    % Place INV cell
    n = n + 1;
    elements = [elements, make_cell(sprintf('el_%d', n), cells.inv, -20, -15)];

    % Place NAND2 cell
    n = n + 1;
    elements = [elements, make_cell(sprintf('el_%d', n), cells.nand2, 5, -15)];

    % Interconnect wire (Metal1, INV output to NAND2 input)
    n = n + 1;
    elements = [elements, make_wire(sprintf('el_%d', n), 'metal1', ...
                [-4 -3; 5 -3], 2)];

    % VDD bus (Metal2)
    n = n + 1;
    elements = [elements, make_rect(sprintf('el_%d', n), 'metal2', -22, -18, 54, 3)];

    % GND bus (Metal2)
    n = n + 1;
    elements = [elements, make_rect(sprintf('el_%d', n), 'metal2', -22, 11, 54, 3)];

    % Labels
    n = n + 1;
    elements = [elements, make_label(sprintf('el_%d', n), 'metal2', -22, -19, 'VDD')];
    n = n + 1;
    elements = [elements, make_label(sprintf('el_%d', n), 'metal2', -22, 16, 'GND')];

    % Vias connecting Metal1 rails to Metal2 buses
    via_positions = [-12, -15; -12, 9; 17, -15; 17, 9];
    for v = 1:size(via_positions, 1)
        n = n + 1;
        elements = [elements, make_via(sprintf('el_%d', n), 'via1', ...
                    via_positions(v,1), via_positions(v,2), 2)]; %#ok<AGROW>
    end

    % N-Well background
    n = n + 1;
    elements = [elements, make_rect(sprintf('el_%d', n), 'nwell', -25, -20, 58, 20)];
end
