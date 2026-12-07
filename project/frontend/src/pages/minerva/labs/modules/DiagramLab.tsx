import React, { useState, useEffect, useRef } from 'react';
import mermaid from 'mermaid';

mermaid.initialize({
  startOnLoad: false,
  theme: 'dark',
  securityLevel: 'loose',
  ...({ suppressErrors: true } as any)
});

export interface DiagramLabProps {
  diagram_type: string;
  topic: string;
  sensitivity_level: number;
  mermaid_schema?: string | null;
  subject?: string;
}

interface DiagramEntry {
  url: string;
  label: string;
  source: string;
  attribution: string;
}

const DIAGRAM_MAP: Record<string, DiagramEntry> = {
  cell_mitosis_stages: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/Animal_mitosis_diagram.svg/1200px-Animal_mitosis_diagram.svg.png',
    label: 'Animal Cell Mitosis Stages',
    source: 'Wikimedia Commons',
    attribution: 'CC BY-SA 3.0',
  },
  photosynthesis_process: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a7/Photosynthesis.gif/300px-Photosynthesis.gif',
    label: 'Photosynthesis Process',
    source: 'Wikimedia Commons',
    attribution: 'Public Domain',
  },
  human_heart_diagram: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e5/Heart_diagram-en.svg/1200px-Heart_diagram-en.svg.png',
    label: 'Human Heart Anatomy',
    source: 'Wikimedia Commons',
    attribution: 'CC BY-SA 3.0',
  },
  digestive_system: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c5/Digestive_system_diagram_en.svg/800px-Digestive_system_diagram_en.svg.png',
    label: 'Human Digestive System',
    source: 'Wikimedia Commons',
    attribution: 'CC BY-SA 3.0',
  },
  food_chain_diagram: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9a/Food_chain.svg/1200px-Food_chain.svg.png',
    label: 'Food Chain Diagram',
    source: 'Wikimedia Commons',
    attribution: 'CC BY-SA 3.0',
  },
  water_cycle: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/94/Water_cycle.png/1200px-Water_cycle.png',
    label: 'The Water Cycle',
    source: 'Wikimedia Commons',
    attribution: 'Public Domain (USGS)',
  },
  periodic_table: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/03/Simple_Periodic_Table_Chart-en.svg/1200px-Simple_Periodic_Table_Chart-en.svg.png',
    label: 'Periodic Table of Elements',
    source: 'Wikimedia Commons',
    attribution: 'CC BY-SA 3.0',
  },
  light_refraction: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/13/Snells_law2.svg/400px-Snells_law2.svg.png',
    label: "Snell's Law – Light Refraction",
    source: 'Wikimedia Commons',
    attribution: 'CC BY-SA 3.0',
  },
  dna_structure: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/4c/DNA_Structure%2BKey%2BLabelled.pn_NoBB.png/800px-DNA_Structure%2BKey%2BLabelled.pn_NoBB.png',
    label: 'DNA Double Helix Structure',
    source: 'Wikimedia Commons',
    attribution: 'CC BY-SA 3.0',
  },
  plant_cell_diagram: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d8/Plant_cell_structure_svg.svg/1200px-Plant_cell_structure_svg.svg.png',
    label: 'Plant Cell Structure',
    source: 'Wikimedia Commons',
    attribution: 'CC BY-SA 3.0',
  },
  animal_cell_diagram: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/48/Animal_cell_structure_en.svg/1200px-Animal_cell_structure_en.svg.png',
    label: 'Animal Cell Structure',
    source: 'Wikimedia Commons',
    attribution: 'CC BY-SA 3.0',
  },
  human_nervous_system: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b8/Nervous_system_diagram.png/800px-Nervous_system_diagram.png',
    label: 'Human Nervous System',
    source: 'Wikimedia Commons',
    attribution: 'Public Domain',
  },
  human_skeleton: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6a/Human_skeleton_front_en.svg/600px-Human_skeleton_front_en.svg.png',
    label: 'Human Skeleton (Front View)',
    source: 'Wikimedia Commons',
    attribution: 'CC BY-SA 3.0',
  },
  atom_structure: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/23/Atom_diagram.png/640px-Atom_diagram.png',
    label: 'Atomic Structure Model',
    source: 'Wikimedia Commons',
    attribution: 'Public Domain',
  },
  chemical_bonding: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/0b/Covalent_bond_hydrogen.svg/640px-Covalent_bond_hydrogen.svg.png',
    label: 'Covalent Bonding (H₂)',
    source: 'Wikimedia Commons',
    attribution: 'Public Domain',
  },
  acid_base_ph: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/16/PH_scale_2.svg/1200px-PH_scale_2.svg.png',
    label: 'pH Scale – Acids and Bases',
    source: 'Wikimedia Commons',
    attribution: 'CC BY-SA 3.0',
  },
  newton_laws: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/70/Newton%27s_law_of_universal_gravitation.svg/640px-Newton%27s_law_of_universal_gravitation.svg.png',
    label: "Newton's Law of Gravitation",
    source: 'Wikimedia Commons',
    attribution: 'Public Domain',
  },
  electromagnetic_spectrum: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/cf/EM_Spectrum_Properties_edit.svg/1200px-EM_Spectrum_Properties_edit.svg.png',
    label: 'Electromagnetic Spectrum',
    source: 'Wikimedia Commons',
    attribution: 'CC BY-SA 3.0',
  },
  simple_pendulum: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b2/Simple_gravity_pendulum.svg/400px-Simple_gravity_pendulum.svg.png',
    label: 'Simple Pendulum Diagram',
    source: 'Wikimedia Commons',
    attribution: 'CC BY-SA 3.0',
  },
  ohms_law_circuit: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/91/Ohms_law_triangle.svg/400px-Ohms_law_triangle.svg.png',
    label: "Ohm's Law Triangle (V = IR)",
    source: 'Wikimedia Commons',
    attribution: 'CC BY-SA 3.0',
  },
  solar_system: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/cb/Planets2013.svg/1200px-Planets2013.svg.png',
    label: 'Solar System (to scale)',
    source: 'Wikimedia Commons',
    attribution: 'CC BY-SA 3.0',
  },
  earth_layers: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/07/Earth-cutaway-schematic-english.svg/800px-Earth-cutaway-schematic-english.svg.png',
    label: "Earth's Layers (Cross Section)",
    source: 'Wikimedia Commons',
    attribution: 'CC BY-SA 3.0',
  },
  rock_cycle: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/51/Rock_cycle_nps.jpg/1200px-Rock_cycle_nps.jpg',
    label: 'The Rock Cycle',
    source: 'Wikimedia Commons',
    attribution: 'Public Domain (NPS)',
  },
  carbon_cycle: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/82/Carbon_cycle-cute_diagram.svg/1200px-Carbon_cycle-cute_diagram.svg.png',
    label: 'The Carbon Cycle',
    source: 'Wikimedia Commons',
    attribution: 'CC BY-SA 3.0',
  },
  nitrogen_cycle: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5a/Nitrogen_Cycle.svg/1200px-Nitrogen_Cycle.svg.png',
    label: 'The Nitrogen Cycle',
    source: 'Wikimedia Commons',
    attribution: 'CC BY-SA 3.0',
  },
  plant_reproduction: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/4a/Lifecycle_of_a_flowering_plant.svg/1200px-Lifecycle_of_a_flowering_plant.svg.png',
    label: 'Life Cycle of a Flowering Plant',
    source: 'Wikimedia Commons',
    attribution: 'CC BY-SA 3.0',
  },
  human_respiratory: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/61/Illu_conducting_passages.svg/800px-Illu_conducting_passages.svg.png',
    label: 'Human Respiratory System',
    source: 'Wikimedia Commons',
    attribution: 'Public Domain',
  },
  blood_cell_types: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/04/Blausen_0761_RedBloodCells_cropped.jpg/640px-Blausen_0761_RedBloodCells_cropped.jpg',
    label: 'Red Blood Cells (SEM)',
    source: 'Wikimedia Commons',
    attribution: 'CC BY 3.0',
  },
  demand_supply_curve: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6d/Supply-and-demand.svg/640px-Supply-and-demand.svg.png',
    label: 'Supply and Demand Curve',
    source: 'Wikimedia Commons',
    attribution: 'CC BY-SA 3.0',
  },
  mendelian_genetics: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6f/Punnett_square_mendel_flowers.svg/640px-Punnett_square_mendel_flowers.svg.png',
    label: 'Punnett Square – Mendelian Genetics',
    source: 'Wikimedia Commons',
    attribution: 'CC BY-SA 3.0',
  },
  wave_types: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/90/EM_Wave.gif/300px-EM_Wave.gif',
    label: 'Transverse Electromagnetic Wave',
    source: 'Wikimedia Commons',
    attribution: 'CC BY-SA 3.0',
  },
  eye_anatomy: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1e/Schematic_diagram_of_the_human_eye_en.svg/1200px-Schematic_diagram_of_the_human_eye_en.svg.png',
    label: 'Human Eye Anatomy',
    source: 'Wikimedia Commons',
    attribution: 'CC BY-SA 3.0',
  },
};

interface LabelInfo {
  name: string;
  x: number; // percentage
  y: number; // percentage
  desc: string;
}

const LABEL_OVERLAYS: Record<string, LabelInfo[]> = {
  heart: [
    { name: 'Aorta', x: 50, y: 15, desc: 'The main artery carrying oxygenated blood from the left ventricle to the rest of the body.' },
    { name: 'Left Atrium', x: 65, y: 35, desc: 'Receives oxygen-rich blood from the lungs and pumps it to the left ventricle.' },
    { name: 'Left Ventricle', x: 65, y: 65, desc: 'Pumps oxygen-rich blood to the body through the aorta.' },
    { name: 'Right Atrium', x: 35, y: 35, desc: 'Receives deoxygenated blood from the body and pumps it to the right ventricle.' },
    { name: 'Right Ventricle', x: 35, y: 65, desc: 'Pumps deoxygenated blood to the lungs through the pulmonary artery.' }
  ],
  photosynthesis: [
    { name: 'Sunlight', x: 22, y: 18, desc: 'Light energy absorbed by chlorophyll in the leaves to power carbon fixation.' },
    { name: 'Carbon Dioxide (CO₂)', x: 15, y: 55, desc: 'Enters the leaf from air through tiny pores called stomata.' },
    { name: 'Oxygen (O₂)', x: 82, y: 42, desc: 'Byproduct of water photolysis released back into the air.' },
    { name: 'Water (H₂O)', x: 48, y: 82, desc: 'Absorbed by the roots and transported up the stem to the leaves.' }
  ],
  cell: [
    { name: 'Nucleus', x: 48, y: 42, desc: 'The central cell core housing DNA and directing protein synthesis.' },
    { name: 'Mitochondria', x: 72, y: 62, desc: 'The cell powerhouse, producing ATP energy through cellular respiration.' },
    { name: 'Cell Membrane', x: 12, y: 50, desc: 'The semi-permeable boundary regulating entry and exit of molecules.' },
    { name: 'Ribosomes', x: 32, y: 28, desc: 'Microscopic structures where amino acids are assembled into proteins.' }
  ],
  dna: [
    { name: 'Nitrogenous Base', x: 50, y: 35, desc: 'Adenine, Thymine, Guanine, and Cytosine bases forming base pairs.' },
    { name: 'Phosphate Backbone', x: 25, y: 60, desc: 'Strong sugar-phosphate chains forming the structural outer rails of DNA.' },
    { name: 'Hydrogen Bond', x: 48, y: 52, desc: 'Weak bonds connecting base pairs that zip/unzip during replication.' }
  ],
  mitosis: [
    { name: 'Prophase', x: 20, y: 30, desc: 'Chromosomes condense and spindle fibers begin to form.' },
    { name: 'Metaphase', x: 50, y: 30, desc: 'Chromosomes align along the metaphase plate in the cell center.' },
    { name: 'Anaphase', x: 80, y: 30, desc: 'Sister chromatids are pulled apart to opposite cell poles.' },
    { name: 'Telophase', x: 50, y: 75, desc: 'Nuclear envelopes reform around the separated sets of chromosomes.' }
  ]
};

// Zoom-enabled image viewer with interactive HTML overlays
const ImageViewer: React.FC<{
  src: string;
  alt: string;
  topic: string;
  onOpenLightbox: () => void;
}> = ({ src, alt, topic, onOpenLightbox }) => {
  const [zoom, setZoom] = useState(1);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [activeLabel, setActiveLabel] = useState<LabelInfo | null>(null);

  const handleZoomIn = () => setZoom((z) => Math.min(z + 0.25, 3));
  const handleZoomOut = () => setZoom((z) => Math.max(z - 0.25, 0.5));
  const handleReset = () => { setZoom(1); setActiveLabel(null); };

  // Detect matching label set from topic
  const getLabels = (): LabelInfo[] => {
    const lower = topic.toLowerCase();
    if (lower.includes('heart')) return LABEL_OVERLAYS.heart;
    if (lower.includes('photo') || lower.includes('synthesis')) return LABEL_OVERLAYS.photosynthesis;
    if (lower.includes('mitosis') || lower.includes('division')) return LABEL_OVERLAYS.mitosis;
    if (lower.includes('dna') || lower.includes('helix')) return LABEL_OVERLAYS.dna;
    if (lower.includes('cell')) return LABEL_OVERLAYS.cell;
    
    // Dynamic Fallback labels for generic topics
    return [
      { name: 'Primary Structure', x: 30, y: 25, desc: 'The main entry or top-level element of the ' + topic + ' diagram.' },
      { name: 'Reaction Core', x: 50, y: 50, desc: 'The central process or critical core of ' + topic + '.' },
      { name: 'Product Release', x: 70, y: 75, desc: 'The output, terminal state, or result of ' + topic + '.' }
    ];
  };

  const labels = getLabels();

  if (failed) return null;

  return (
    <div className="relative w-full overflow-hidden rounded-xl bg-white/3 border border-white/10 flex flex-col">
      {/* Zoom controls */}
      <div className="absolute top-2 right-2 z-20 flex gap-1 bg-black/50 backdrop-blur-sm rounded-lg p-1 border border-white/10">
        <button
          onClick={handleZoomOut}
          className="w-7 h-7 flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 rounded-md text-sm font-bold transition-colors"
          title="Zoom out"
        >
          −
        </button>
        <button
          onClick={handleReset}
          className="px-2 h-7 flex items-center justify-center text-white/50 hover:text-white/80 text-xs transition-colors"
          title="Reset zoom"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          onClick={handleZoomIn}
          className="w-7 h-7 flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 rounded-md text-sm font-bold transition-colors"
          title="Zoom in"
        >
          +
        </button>
        <div className="w-px bg-white/10 mx-0.5" />
        <button
          onClick={onOpenLightbox}
          className="w-7 h-7 flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 rounded-md text-xs transition-colors"
          title="Full screen"
        >
          ⛶
        </button>
      </div>

      {/* Image container with HTML absolute overlays */}
      <div className="overflow-auto relative max-h-80 flex items-center justify-center p-2 min-h-[250px]">
        {/* Skeleton */}
        {!loaded && (
          <div className="absolute inset-0 flex items-center justify-center z-10">
            <div className="w-full h-64 bg-gradient-to-r from-white/5 via-white/10 to-white/5 animate-pulse rounded-xl" />
          </div>
        )}

        <div className="relative inline-block max-w-full" style={{ transform: `scale(${zoom})`, transformOrigin: 'center' }}>
          <img
            src={src}
            alt={alt}
            onLoad={() => setLoaded(true)}
            onError={() => { setLoaded(true); setFailed(true); }}
            className={`max-w-full object-contain cursor-zoom-in transition-all duration-300 rounded-lg max-h-[280px] ${
              loaded ? 'opacity-100' : 'opacity-0'
            }`}
          />
          
          {/* Glowing HTML Labels Overlay */}
          {loaded && labels.map((lbl, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setActiveLabel(lbl)}
              style={{ left: `${lbl.x}%`, top: `${lbl.y}%` }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black border transition-all cursor-pointer shadow-lg
                ${activeLabel?.name === lbl.name 
                  ? 'bg-indigo-500 text-white border-white scale-125 z-30 shadow-indigo-500/50' 
                  : 'bg-black/80 text-indigo-400 border-indigo-500/50 hover:bg-indigo-500 hover:text-white z-20 hover:scale-115'
                }`}
              title={lbl.name}
            >
              {i + 1}
            </button>
          ))}
        </div>
      </div>

      {/* Live Label Detail Card Box (Always ₹0) */}
      {activeLabel && (
        <div className="p-4 bg-indigo-950/30 border-t border-white/10 flex flex-col gap-1.5 animate-in slide-in-from-bottom duration-250 shrink-0">
          <div className="flex justify-between items-center">
            <h4 className="text-xs font-black text-indigo-400 uppercase tracking-widest flex items-center gap-1.5">
              <span>📍 Label:</span>
              <span className="text-white">{activeLabel.name}</span>
            </h4>
            <button 
              type="button" 
              onClick={() => setActiveLabel(null)}
              className="text-gray-500 hover:text-white text-[10px] uppercase font-bold"
            >
              Close
            </button>
          </div>
          <p className="text-gray-300 text-xs leading-relaxed">{activeLabel.desc}</p>
        </div>
      )}
    </div>
  );
};

// Full-screen lightbox
const Lightbox: React.FC<{ src: string; alt: string; onClose: () => void }> = ({
  src, alt, onClose,
}) => {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/90 backdrop-blur-md"
      onClick={onClose}
    >
      <button
        className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white text-xl flex items-center justify-center transition-colors border border-white/20"
        onClick={onClose}
      >
        ✕
      </button>
      <img
        src={src}
        alt={alt}
        className="max-w-[95vw] max-h-[95vh] object-contain rounded-xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      />
    </div>
  );
};

// Placeholder when image fails or not found
const DiagramPlaceholder: React.FC<{ diagramType: string; topic: string; onToggleFallback?: () => void }> = ({
  diagramType, topic, onToggleFallback,
}) => {
  const searchUrl = `https://commons.wikimedia.org/w/index.php?search=${encodeURIComponent(
    (topic || '') + ' diagram'
  )}&title=Special:MediaSearch&type=image`;

  return (
    <div className="flex flex-col items-center justify-center gap-4 py-8 px-6 rounded-xl bg-white/3 border border-dashed border-white/15">
      <div className="w-16 h-16 rounded-2xl bg-white/5 flex items-center justify-center">
        <span className="text-3xl">🖼️</span>
      </div>
      <div className="text-center">
        <p className="text-white/60 text-sm font-medium mb-1">Diagram not loaded</p>
        <p className="text-white/30 text-xs font-mono bg-white/5 px-2 py-1 rounded-lg inline-block">
          {diagramType}
        </p>
      </div>
      <div className="flex flex-wrap gap-2.5 justify-center">
        <a
          href={searchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 text-xs font-bold hover:bg-indigo-500/30 transition-all uppercase tracking-wider"
        >
          <span>🔍 Search Commons</span>
        </a>
        {onToggleFallback && (
          <button
            type="button"
            onClick={onToggleFallback}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-md active:scale-95 border border-indigo-400/20 uppercase tracking-wider"
          >
            <span>🎨 Interactive 2D Visualizer</span>
          </button>
        )}
      </div>
    </div>
  );
};

const MermaidRenderer: React.FC<{ chart: string; onToggleFallback?: () => void }> = ({ chart, onToggleFallback }) => {
  const [svgHtml, setSvgHtml] = useState<string>('');
  const [error, setError] = useState<boolean>(false);

  useEffect(() => {
    setError(false);
    const id = `mermaid-${Math.floor(Math.random() * 100000)}`; // rule: element id, not shown
    
    const renderDiagram = async () => {
      try {
        // Step 1: Pre-validate syntax. If invalid, this throws and bypasses the render step!
        await mermaid.parse(chart);
        const { svg } = await mermaid.render(id, chart);
        setSvgHtml(svg);
      } catch (err) {
        console.warn('Mermaid rendering validation caught error:', err);
        setError(true);
        // Step 2: Immediate DOM cleanup of any stray containers generated by Mermaid
        const stray = document.getElementById(id);
        if (stray) stray.remove();
        
        // Step 3: Remove any leftover error tooltip divs added to the body
        const strays = document.querySelectorAll('.mermaidTooltip, [id^="d3-"], [id^="mermaid-"]');
        strays.forEach((el) => {
          if (el && !el.querySelector('svg')) {
            el.remove();
          }
        });
      }
    };

    renderDiagram();
  }, [chart]);

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-8 px-6 bg-indigo-950/20 border border-indigo-500/20 rounded-2xl text-center">
        <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 flex items-center justify-center text-indigo-400 text-2xl">
          📊
        </div>
        <div>
          <h4 className="text-white font-black text-xs uppercase tracking-wider mb-1">आरेख उपलब्ध नहीं है</h4>
          <p className="text-gray-400 text-[10px] font-medium uppercase tracking-wider">Diagram not available for this topic.</p>
        </div>
        {onToggleFallback && (
          <button
            type="button"
            onClick={onToggleFallback}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-md active:scale-95 border border-indigo-400/20"
          >
            🎨 Switch to Interactive 2D Visualizer
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="w-full flex items-center justify-center p-6 bg-[#0b0c10]/80 border border-white/5 rounded-2xl overflow-auto max-h-[400px] shadow-inner scrollbar-thin">
      <div 
        className="w-full max-w-full flex justify-center [&_svg]:max-w-full [&_svg]:h-auto"
        dangerouslySetInnerHTML={{ __html: svgHtml }}
      />
    </div>
  );
};

interface Node {
  id: string;
  label: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
}

const CanvasConceptFlow: React.FC<{ topic: string }> = ({ topic }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const nodesRef = useRef<Node[]>([]);
  const dragNodeRef = useRef<Node | null>(null);
  const animationRef = useRef<number | null>(null);

  useEffect(() => {
    const labels = [
      topic || "Main Topic",
      "Core Process",
      "Key Features",
      "Structure Nodes",
      "Interactive Layer",
      "Function Cycle",
      "Visual Model"
    ];
    
    const lower = (topic || '').toLowerCase();
    if (lower.includes('fungi') || lower.includes('mushroom')) {
      labels[0] = "Kingdom Fungi";
      labels[1] = "Eukaryotic Cells";
      labels[2] = "Decomposers";
      labels[3] = "Mycelium Roots";
      labels[4] = "Spore Release";
      labels[5] = "Chitin Cell Wall";
      labels[6] = "Heterotrophic";
    } else if (lower.includes('heart') || lower.includes('cardio')) {
      labels[0] = "Human Heart";
      labels[1] = "Left Ventricle";
      labels[2] = "Right Ventricle";
      labels[3] = "Atrium Chamber";
      labels[4] = "Aorta Pathway";
      labels[5] = "Pulmonary Valve";
      labels[6] = "Oxygenated Flow";
    } else if (lower.includes('cell')) {
      labels[0] = "Cell Biology";
      labels[1] = "Nucleus";
      labels[2] = "Mitochondria";
      labels[3] = "Cytoplasm Fluid";
      labels[4] = "Cell Membrane";
      labels[5] = "Ribosomes";
      labels[6] = "Organelles";
    }

    const colors = [
      '#ef4444',
      '#3b82f6',
      '#10b981',
      '#f59e0b',
      '#8b5cf6',
      '#ec4899',
      '#06b6d4',
    ];

    nodesRef.current = labels.map((lbl, idx) => ({
      id: `node-${idx}`,
      label: lbl,
      x: 100 + Math.random() * 200, // rule: element id, not shown
      y: 80 + Math.random() * 140, // rule: element id, not shown
      vx: (Math.random() - 0.5) * 1.5, // rule: element id, not shown
      vy: (Math.random() - 0.5) * 1.5, // rule: element id, not shown
      color: colors[idx % colors.length],
      size: idx === 0 ? 55 : 45,
    }));
  }, [topic]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = canvas.width = canvas.clientWidth;
    let height = canvas.height = canvas.clientHeight;

    const resizeObserver = new ResizeObserver(() => {
      if (canvas) {
        width = canvas.width = canvas.clientWidth;
        height = canvas.height = canvas.clientHeight;
      }
    });
    resizeObserver.observe(canvas);

    const handleMouseDown = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      const hitNode = nodesRef.current.find((node: Node) => Math.hypot(node.x - mx, node.y - my) < node.size);
      if (hitNode) {
        dragNodeRef.current = hitNode;
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!dragNodeRef.current) return;
      const rect = canvas.getBoundingClientRect();
      dragNodeRef.current.x = e.clientX - rect.left;
      dragNodeRef.current.y = e.clientY - rect.top;
    };

    const handleMouseUp = () => {
      dragNodeRef.current = null;
    };

    canvas.addEventListener('mousedown', handleMouseDown);
    canvas.addEventListener('mousemove', handleMouseMove);
    canvas.addEventListener('mouseup', handleMouseUp);

    const render = () => {
      ctx.fillStyle = '#06050b';
      ctx.fillRect(0, 0, width, height);

      // Grid background
      ctx.strokeStyle = '#1e1b4b';
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      const nodes = nodesRef.current;
      const centerNode = nodes[0];
      if (centerNode) {
        ctx.strokeStyle = 'rgba(99, 102, 241, 0.4)';
        ctx.lineWidth = 2;
        nodes.forEach((node: Node, idx: number) => {
          if (idx !== 0) {
            ctx.beginPath();
            ctx.moveTo(centerNode.x, centerNode.y);
            ctx.lineTo(node.x, node.y);
            ctx.stroke();

            const t = (Date.now() * 0.002 + idx) % 1;
            const px = centerNode.x + (node.x - centerNode.x) * t;
            const py = centerNode.y + (node.y - centerNode.y) * t;
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(px, py, 3.5, 0, Math.PI * 2);
            ctx.fill();
          }
        });
      }

      nodes.forEach((node: Node, idx: number) => {
        if (node !== dragNodeRef.current) {
          node.x += node.vx;
          node.y += node.vy;

          if (node.x < node.size || node.x > width - node.size) {
            node.vx *= -1;
            node.x = Math.max(node.size, Math.min(width - node.size, node.x));
          }
          if (node.y < node.size || node.y > height - node.size) {
            node.vy *= -1;
            node.y = Math.max(node.size, Math.min(height - node.size, node.y));
          }

          if (idx !== 0 && centerNode) {
            const dx = centerNode.x - node.x;
            const dy = centerNode.y - node.y;
            const dist = Math.hypot(dx, dy);
            if (dist > 140) {
              node.vx += (dx / dist) * 0.02;
              node.vy += (dy / dist) * 0.02;
            } else if (dist < 70) {
              node.vx -= (dx / dist) * 0.03;
              node.vy -= (dy / dist) * 0.03;
            }
          }
        }

        const gradient = ctx.createRadialGradient(node.x, node.y, 5, node.x, node.y, node.size);
        gradient.addColorStop(0, '#111026');
        gradient.addColorStop(1, node.color);

        ctx.fillStyle = gradient;
        ctx.shadowBlur = 12;
        ctx.shadowColor = node.color;
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.size - 2, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        
        const words = node.label.split(' ');
        if (words.length > 1) {
          ctx.fillText(words[0], node.x, node.y - 6);
          ctx.fillText(words.slice(1).join(' '), node.x, node.y + 6);
        } else {
          ctx.fillText(node.label, node.x, node.y);
        }
      });

      ctx.fillStyle = 'rgba(15, 12, 30, 0.8)';
      ctx.strokeStyle = '#4f46e5';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(10, height - 45, width - 20, 35, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '9px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('💡 Drag nodes to reorganize concept flowchart. Pulses represent synapse energy transfer.', 20, height - 23);

      animationRef.current = requestAnimationFrame(render);
    };

    render();

    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
      resizeObserver.disconnect();
      if (canvas) {
        canvas.removeEventListener('mousedown', handleMouseDown);
        canvas.removeEventListener('mousemove', handleMouseMove);
        canvas.removeEventListener('mouseup', handleMouseUp);
      }
    };
  }, []);

  return <canvas ref={canvasRef} className="w-full h-80 block rounded-2xl border border-indigo-500/20 shadow-inner animate-in fade-in duration-300" />;
};

const DiagramLab: React.FC<DiagramLabProps> = ({
  diagram_type,
  topic,
  sensitivity_level,
  mermaid_schema,
  subject,
}) => {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [dynamicDiagram, setDynamicDiagram] = useState<DiagramEntry | null>(null);
  const [loading, setLoading] = useState(false);
  const [show2DFallback, setShow2DFallback] = useState(false);

  const mappedEntry = diagram_type ? DIAGRAM_MAP[diagram_type] ?? null : null;
  const entry = mappedEntry || dynamicDiagram;

  useEffect(() => {
    setImageFailed(false);
    setLightboxOpen(false);
    setDynamicDiagram(null);
    setShow2DFallback(false);

    if (diagram_type && DIAGRAM_MAP[diagram_type]) {
      return;
    }

    let searchQuery = (topic || '').replace(/[?._\-]/g, '').trim();
    const lowerTopic = searchQuery.toLowerCase();
    
    if (lowerTopic === 'sex' || lowerTopic.includes('what is sex') || lowerTopic.includes('biological sex') || lowerTopic === 'gender' || lowerTopic.includes('reproduction')) {
      searchQuery = 'chromosomes sex determination biology';
    } else {
      const activeSubject = subject || 'science';
      searchQuery = `${searchQuery} ${activeSubject} diagram`;
    }

    setLoading(true);
    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=filetype:bitmap|png|jpg|gif%20${encodeURIComponent(searchQuery)}&gsrlimit=5&prop=pageimages|imageinfo&iiprop=url&pithumbsize=1000&format=json&origin=*`;

    fetch(url)
      .then((r) => r.json())
      .then((data) => {
        const pages = data?.query?.pages;
        if (pages) {
          const pageKey = Object.keys(pages).find((key) => pages[key].thumbnail?.source);
          if (pageKey) {
            const page = pages[pageKey];
            setDynamicDiagram({
              url: page.thumbnail.source,
              label: page.title.replace('File:', '').replace(/\.[^/.]+$/, '').replace(/_/g, ' '),
              source: 'Wikimedia Commons',
              attribution: 'Public Domain / Creative Commons',
            });
            setImageFailed(false);
            return;
          }
        }
        
        // Zero-Cost Fallback: Pollinations.ai (Pre-seeded clean textless diagram)
        const cleanPrompt = `${searchQuery} blank scientific structure diagram, no text labels, clean white background, high quality textbook illustration`;
        const pollinationsUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(cleanPrompt)}?width=1024&height=768&nologo=true&seed=42`;
        setDynamicDiagram({
          url: pollinationsUrl,
          label: topic + ' (AI Generated Diagram)',
          source: 'Pollinations.ai (Free Hub)',
          attribution: 'Public Domain / Creative Commons 0',
        });
        setImageFailed(false);
      })
      .catch((err) => {
        console.error('Failed to fetch dynamic diagram, falling back to Pollinations:', err);
        const cleanPrompt = `${searchQuery} blank scientific structure diagram, no text labels, clean white background, high quality textbook illustration`;
        const pollinationsUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(cleanPrompt)}?width=1024&height=768&nologo=true&seed=42`;
        setDynamicDiagram({
          url: pollinationsUrl,
          label: topic + ' (AI Generated Diagram)',
          source: 'Pollinations.ai (Free Hub)',
          attribution: 'Public Domain / Creative Commons 0',
        });
        setImageFailed(false);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [diagram_type, topic, subject]);

  return (
    <div className="flex flex-col gap-4 p-4 h-full overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-white/80">{topic || 'Diagram'}</h3>
          {entry && !show2DFallback && (
            <p className="text-xs text-white/40 mt-0.5">{entry.label}</p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShow2DFallback(!show2DFallback)}
            className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-[10px] font-black uppercase tracking-wider transition-all border border-indigo-400/20 active:scale-95 shadow-md"
          >
            {show2DFallback ? "🖼️ Show Image/Schema" : "🎨 Interactive 2D Flow"}
          </button>

          {sensitivity_level > 0 && (
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-medium">
              <span>📚</span>
              <span>NCERT Reference</span>
            </span>
          )}
        </div>
      </div>

      {/* Diagram viewer */}
      {show2DFallback ? (
        <CanvasConceptFlow topic={topic || ''} />
      ) : mermaid_schema ? (
        <MermaidRenderer chart={mermaid_schema} onToggleFallback={() => setShow2DFallback(true)} />
      ) : loading ? (
        <div className="flex flex-col items-center justify-center py-12 px-6 rounded-xl bg-white/3 border border-white/10 animate-pulse">
          <div className="w-10 h-10 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mb-3" />
          <p className="text-white/60 text-sm">Searching Wikimedia Commons for educational diagrams...</p>
        </div>
      ) : entry && !imageFailed ? (
        <>
          <ImageViewer
            src={entry.url}
            alt={entry.label}
            topic={topic || ''}
            onOpenLightbox={() => setLightboxOpen(true)}
          />
          {/* Attribution */}
          <div className="flex items-center justify-between text-xs text-white/25">
            <span>Source: {entry.source}</span>
            <span>{entry.attribution}</span>
          </div>
        </>
      ) : (
        <DiagramPlaceholder 
          diagramType={diagram_type ?? 'unknown'} 
          topic={topic || ''} 
          onToggleFallback={() => setShow2DFallback(true)} 
        />
      )}

      {/* Hidden img to pre-detect failure if entry exists */}
      {entry && (
        <img
          src={entry.url}
          alt=""
          className="hidden"
          onError={() => setImageFailed(true)}
        />
      )}

      {/* Lightbox */}
      {lightboxOpen && entry && (
        <Lightbox
          src={entry.url}
          alt={entry.label}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </div>
  );
};

export default DiagramLab;
