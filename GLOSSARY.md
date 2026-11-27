# DrawIO AV

Domain vocabulary for designing audio, video, and lighting system diagrams, plots, and production schedules in DrawIO AV.

## Language

### Hardware & Catalog

**Equipment**:
Any physical piece of audio, video, lighting, or network hardware represented on a diagram.
_Avoid_: Item, gear, hardware, block, node

**Role**:
The functional responsibility of a specific piece of Equipment within the system (such as *Program Switcher* or *FOH Switch*), distinct from its Make and Model.
_Avoid_: Purpose, label, title

**Port**:
A discrete physical input or output connection point on a piece of Equipment where a Cable terminates.
_Avoid_: Pin, jack, socket, terminal

**Fixture**:
A lighting instrument—a specialized kind of Equipment—that occupies a DMX Footprint and carries a Fixture ID on a plot.
_Avoid_: Light, lamp, luminaire

**Fixture ID**:
The operator-facing identifier assigned to a Fixture for lighting console control and plot reference.
_Avoid_: Unit number, channel number, count ID

**DMX Mode**:
A named control personality of a Fixture that determines its DMX Footprint.
_Avoid_: Personality, profile mode

**DMX Footprint**:
The number of consecutive DMX addresses consumed by a Fixture in its active DMX Mode.
_Avoid_: Channel count, slot count

**Device Profile**:
A reusable specification of a particular Make and Model of Equipment, capturing its standard electrical, Port, or DMX characteristics.
_Avoid_: Preset, template, stencil, fixture definition

**Device Catalog**:
The saved collection of Device Profiles available to place onto diagrams.
_Avoid_: Fixture library, database, palette

### Spatial, Power & Connectivity

**Location**:
A physical or logical area, rack, flypack, truss, or zone that encloses and groups Equipment on a diagram, nestable as a hierarchy (such as *Video World / Rack 1*).
_Avoid_: Container, group, box

**Nominal Voltage**:
The diagram-wide reference AC line voltage (such as 120V, 208V, or 230V) used to calculate estimated amperage from Equipment wattage.
_Avoid_: Mains, circuit rating

**Cable**:
A physical connection carrying signal or power between Equipment, defined by its Signal Type, length, and endpoints.
_Avoid_: Line, wire, edge, connector

**Cable ID**:
The unique identifier assigned to an individual Cable for physical run labeling and cross-referencing on a Cable Run Schedule.
_Avoid_: Line number, wire tag

**Signal Type**:
The transport standard or power category of a Cable (such as SDI, HDMI, Ethernet, DMX, XLR, Fiber, NL4, or True1), governing its visual coding and grouping.
_Avoid_: Line-type, wire type, format

### Documentation

**Schedule**:
A structured tabular summary derived from the active diagram—specifically the Bill of Materials (BOM), Power Schedule, IP Schedule, Cable Schedule, or DMX Patch Schedule.
_Avoid_: Table, inventory, list, report

**Cable Pull Summary**:
A bulk view of the Cable Schedule that aggregates Cables by Signal Type and length for warehouse prep.
_Avoid_: Line count, cable inventory

**Cable Run Schedule**:
A point-to-point view of the Cable Schedule listing each individual Cable alongside its Cable ID, Signal Type, length, source Equipment/Port, and destination Equipment/Port.
_Avoid_: Wire list, connection matrix
