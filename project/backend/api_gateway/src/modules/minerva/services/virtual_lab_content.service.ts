import { getDynamicConfig } from '../../../shared/utils/dynamicConfig';
import { mediaLanguageEngine } from './media_language_engine.service';
import { curriculumSyncService } from './curriculum_sync.service';
import * as crypto from 'crypto';

/**
 * Virtual Lab Content (Track Y)
 * - PhET simulations catalog + embed
 * - 3D model pre-fetch from Sketchfab
 * - Video search with language filter
 * - Lab modules for standard concepts
 */

interface PhETSimulation {
    id: string;
    name: string;
    nameLocal?: Record<string, string>;
    description: string;
    descriptionLocal?: Record<string, string>;
    category: 'physics' | 'chemistry' | 'math' | 'earth_science' | 'biology';
    subcategory: string;
    url: string;
    embedUrl: string;
    thumbnail: string;
    languages: string[]; // Supported languages
    gradeLevel: string; // e.g., "6-8", "9-12", "undergrad"
    concepts: string[]; // Key concepts covered
    estimatedTimeMinutes: number;
    hasTeacherGuide: boolean;
    hasStudentWorksheet: boolean;
}

interface LabModule {
    id: string;
    title: string;
    titleLocal?: Record<string, string>;
    subject: string;
    grade: string;
    board: string;
    concepts: string[];
    phetSimulations: string[]; // PhET IDs
    sketchfabModels: string[]; // Sketchfab UIDs
    videos: string[]; // YouTube video IDs
    diagrams: string[]; // Mermaid diagram prompts
    steps: LabStep[];
    safetyNotes: string;
    materialsNeeded: string[];
    estimatedDurationMinutes: number;
    difficulty: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
    language: string;
}

interface LabStep {
    stepNumber: number;
    type: 'OBSERVE' | 'PREDICT' | 'EXPERIMENT' | 'RECORD' | 'ANALYZE' | 'CONCLUDE';
    instruction: string;
    instructionLocal?: Record<string, string>;
    phetAction?: string; // Specific PhET interaction
    sketchfabView?: string; // Sketchfab camera position
    expectedObservation?: string;
    question?: string;
    expectedAnswer?: string;
    hint?: string;
}

export const virtualLabContent = {
    // ---------------------------------------------------------
    // 1. PhET Simulations Catalog
    // ---------------------------------------------------------
    phetCatalog: [
        // Physics
        { id: 'forces-and-motion-basics', name: 'Forces and Motion: Basics', category: 'physics', subcategory: 'mechanics', url: 'https://phet.colorado.edu/sims/html/forces-and-motion-basics/latest/forces-and-motion-basics_en.html', embedUrl: 'https://phet.colorado.edu/sims/html/forces-and-motion-basics/latest/forces-and-motion-basics_en.html', concepts: ['force', 'motion', 'friction', 'acceleration', 'newton laws'], gradeLevel: '6-12', languages: ['en', 'hi', 'gu', 'mr', 'ta', 'te', 'bn', 'kn'], estimatedTimeMinutes: 20, hasTeacherGuide: true, hasStudentWorksheet: true },
        { id: 'gravity-force-lab', name: 'Gravity Force Lab', category: 'physics', subcategory: 'gravity', url: 'https://phet.colorado.edu/sims/html/gravity-force-lab/latest/gravity-force-lab_en.html', embedUrl: 'https://phet.colorado.edu/sims/html/gravity-force-lab/latest/gravity-force-lab_en.html', concepts: ['gravity', 'mass', 'distance', 'inverse square law'], gradeLevel: '9-12', languages: ['en', 'hi', 'gu'], estimatedTimeMinutes: 15, hasTeacherGuide: true, hasStudentWorksheet: true },
        { id: 'energy-skate-park', name: 'Energy Skate Park', category: 'physics', subcategory: 'energy', url: 'https://phet.colorado.edu/sims/html/energy-skate-park-basics/latest/energy-skate-park-basics_en.html', embedUrl: 'https://phet.colorado.edu/sims/html/energy-skate-park-basics/latest/energy-skate-park-basics_en.html', concepts: ['kinetic energy', 'potential energy', 'conservation of energy', 'friction'], gradeLevel: '6-12', languages: ['en', 'hi', 'gu', 'mr'], estimatedTimeMinutes: 20, hasTeacherGuide: true, hasStudentWorksheet: true },
        { id: 'pendulum-lab', name: 'Pendulum Lab', category: 'physics', subcategory: 'oscillations', url: 'https://phet.colorado.edu/sims/html/pendulum-lab/latest/pendulum-lab_en.html', embedUrl: 'https://phet.colorado.edu/sims/html/pendulum-lab/latest/pendulum-lab_en.html', concepts: ['period', 'frequency', 'amplitude', 'length', 'gravity'], gradeLevel: '9-12', languages: ['en', 'hi', 'gu'], estimatedTimeMinutes: 15, hasTeacherGuide: true, hasStudentWorksheet: true },
        { id: 'wave-on-a-string', name: 'Wave on a String', category: 'physics', subcategory: 'waves', url: 'https://phet.colorado.edu/sims/html/wave-on-a-string/latest/wave-on-a-string_en.html', embedUrl: 'https://phet.colorado.edu/sims/html/wave-on-a-string/latest/wave-on-a-string_en.html', concepts: ['wavelength', 'frequency', 'amplitude', 'wave speed', 'transverse waves'], gradeLevel: '9-12', languages: ['en', 'hi', 'gu', 'mr'], estimatedTimeMinutes: 15, hasTeacherGuide: true, hasStudentWorksheet: true },
        { id: 'ohms-law', name: "Ohm's Law", category: 'physics', subcategory: 'electricity', url: 'https://phet.colorado.edu/sims/html/ohms-law/latest/ohms-law_en.html', embedUrl: 'https://phet.colorado.edu/sims/html/ohms-law/latest/ohms-law_en.html', concepts: ['voltage', 'current', 'resistance', 'ohm law', 'circuits'], gradeLevel: '9-12', languages: ['en', 'hi', 'gu', 'mr', 'ta'], estimatedTimeMinutes: 15, hasTeacherGuide: true, hasStudentWorksheet: true },
        { id: 'circuit-construction-kit-dc', name: 'Circuit Construction Kit: DC', category: 'physics', subcategory: 'electricity', url: 'https://phet.colorado.edu/sims/html/circuit-construction-kit-dc/latest/circuit-construction-kit-dc_en.html', embedUrl: 'https://phet.colorado.edu/sims/html/circuit-construction-kit-dc/latest/circuit-construction-kit-dc_en.html', concepts: ['series circuit', 'parallel circuit', 'voltage', 'current', 'resistance', 'bulb brightness'], gradeLevel: '9-12', languages: ['en', 'hi', 'gu', 'mr', 'ta'], estimatedTimeMinutes: 25, hasTeacherGuide: true, hasStudentWorksheet: true },
        { id: 'charges-and-fields', name: 'Charges and Fields', category: 'physics', subcategory: 'electrostatics', url: 'https://phet.colorado.edu/sims/html/charges-and-fields/latest/charges-and-fields_en.html', embedUrl: 'https://phet.colorado.edu/sims/html/charges-and-fields/latest/charges-and-fields_en.html', concepts: ['electric field', 'electric potential', 'point charges', 'dipole', 'equipotential'], gradeLevel: '11-12', languages: ['en', 'hi', 'gu'], estimatedTimeMinutes: 20, hasTeacherGuide: true, hasStudentWorksheet: true },
        { id: 'projectile-motion', name: 'Projectile Motion', category: 'physics', subcategory: 'kinematics', url: 'https://phet.colorado.edu/sims/html/projectile-motion/latest/projectile-motion_en.html', embedUrl: 'https://phet.colorado.edu/sims/html/projectile-motion/latest/projectile-motion_en.html', concepts: ['trajectory', 'range', 'maximum height', 'launch angle', 'air resistance'], gradeLevel: '11-12', languages: ['en', 'hi', 'gu'], estimatedTimeMinutes: 20, hasTeacherGuide: true, hasStudentWorksheet: true },

        // Chemistry
        { id: 'build-an-atom', name: 'Build an Atom', category: 'chemistry', subcategory: 'atomic structure', url: 'https://phet.colorado.edu/sims/html/build-an-atom/latest/build-an-atom_en.html', embedUrl: 'https://phet.colorado.edu/sims/html/build-an-atom/latest/build-an-atom_en.html', concepts: ['protons', 'neutrons', 'electrons', 'isotopes', 'ions', 'atomic number', 'mass number'], gradeLevel: '9-12', languages: ['en', 'hi', 'gu', 'mr', 'ta'], estimatedTimeMinutes: 15, hasTeacherGuide: true, hasStudentWorksheet: true },
        { id: 'build-a-molecule', name: 'Build a Molecule', category: 'chemistry', subcategory: 'chemical bonding', url: 'https://phet.colorado.edu/sims/html/build-a-molecule/latest/build-a-molecule_en.html', embedUrl: 'https://phet.colorado.edu/sims/html/build-a-molecule/latest/build-a-molecule_en.html', concepts: ['molecular formula', 'chemical bonds', 'valence', 'lewis structure'], gradeLevel: '9-12', languages: ['en', 'hi', 'gu'], estimatedTimeMinutes: 15, hasTeacherGuide: true, hasStudentWorksheet: true },
        { id: 'balancing-chemical-equations', name: 'Balancing Chemical Equations', category: 'chemistry', subcategory: 'stoichiometry', url: 'https://phet.colorado.edu/sims/html/balancing-chemical-equations/latest/balancing-chemical-equations_en.html', embedUrl: 'https://phet.colorado.edu/sims/html/balancing-chemical-equations/latest/balancing-chemical-equations_en.html', concepts: ['conservation of mass', 'coefficients', 'reactants', 'products', 'stoichiometry'], gradeLevel: '9-12', languages: ['en', 'hi', 'gu', 'mr'], estimatedTimeMinutes: 20, hasTeacherGuide: true, hasStudentWorksheet: true },
        { id: 'reactants-products-leftovers', name: 'Reactants, Products, and Leftovers', category: 'chemistry', subcategory: 'stoichiometry', url: 'https://phet.colorado.edu/sims/html/reactants-products-leftovers/latest/reactants-products-leftovers_en.html', embedUrl: 'https://phet.colorado.edu/sims/html/reactants-products-leftovers/latest/reactants-products-leftovers_en.html', concepts: ['limiting reactant', 'excess reactant', 'theoretical yield', 'percent yield'], gradeLevel: '11-12', languages: ['en', 'hi', 'gu'], estimatedTimeMinutes: 20, hasTeacherGuide: true, hasStudentWorksheet: true },
        { id: 'concentration', name: 'Concentration', category: 'chemistry', subcategory: 'solutions', url: 'https://phet.colorado.edu/sims/html/concentration/latest/concentration_en.html', embedUrl: 'https://phet.colorado.edu/sims/html/concentration/latest/concentration_en.html', concepts: ['molarity', 'molality', 'dilution', 'saturated', 'unsaturated'], gradeLevel: '11-12', languages: ['en', 'hi', 'gu'], estimatedTimeMinutes: 15, hasTeacherGuide: true, hasStudentWorksheet: true },
        { id: 'ph-scale', name: 'pH Scale', category: 'chemistry', subcategory: 'acids-bases', url: 'https://phet.colorado.edu/sims/html/ph-scale/latest/ph-scale_en.html', embedUrl: 'https://phet.colorado.edu/sims/html/ph-scale/latest/ph-scale_en.html', concepts: ['pH', 'acids', 'bases', 'hydronium', 'hydroxide', 'neutralization'], gradeLevel: '9-12', languages: ['en', 'hi', 'gu', 'mr'], estimatedTimeMinutes: 15, hasTeacherGuide: true, hasStudentWorksheet: true },
        { id: 'acid-base-solutions', name: 'Acid-Base Solutions', category: 'chemistry', subcategory: 'acids-bases', url: 'https://phet.colorado.edu/sims/html/acid-base-solutions/latest/acid-base-solutions_en.html', embedUrl: 'https://phet.colorado.edu/sims/html/acid-base-solutions/latest/acid-base-solutions_en.html', concepts: ['strong acid', 'weak acid', 'strong base', 'weak base', 'Ka', 'Kb', 'pH calculation'], gradeLevel: '11-12', languages: ['en', 'hi', 'gu'], estimatedTimeMinutes: 20, hasTeacherGuide: true, hasStudentWorksheet: true },
        { id: 'gas-properties', name: 'Gas Properties', category: 'chemistry', subcategory: 'gas laws', url: 'https://phet.colorado.edu/sims/html/gas-properties/latest/gas-properties_en.html', embedUrl: 'https://phet.colorado.edu/sims/html/gas-properties/latest/gas-properties_en.html', concepts: ['ideal gas law', 'Boyle law', 'Charles law', 'pressure', 'volume', 'temperature'], gradeLevel: '11-12', languages: ['en', 'hi', 'gu'], estimatedTimeMinutes: 20, hasTeacherGuide: true, hasStudentWorksheet: true },

        // Math
        { id: 'fractions-intro', name: 'Fractions Intro', category: 'math', subcategory: 'fractions', url: 'https://phet.colorado.edu/sims/html/fractions-intro/latest/fractions-intro_en.html', embedUrl: 'https://phet.colorado.edu/sims/html/fractions-intro/latest/fractions-intro_en.html', concepts: ['numerator', 'denominator', 'equivalent fractions', 'comparing fractions'], gradeLevel: '3-6', languages: ['en', 'hi', 'gu', 'mr', 'ta', 'te', 'bn', 'kn'], estimatedTimeMinutes: 15, hasTeacherGuide: true, hasStudentWorksheet: true },
        { id: 'area-model-algebra', name: 'Area Model Algebra', category: 'math', subcategory: 'algebra', url: 'https://phet.colorado.edu/sims/html/area-model-algebra/latest/area-model-algebra_en.html', embedUrl: 'https://phet.colorado.edu/sims/html/area-model-algebra/latest/area-model-algebra_en.html', concepts: ['distributive property', 'factoring', 'expanding', 'polynomials'], gradeLevel: '9-12', languages: ['en', 'hi', 'gu'], estimatedTimeMinutes: 20, hasTeacherGuide: true, hasStudentWorksheet: true },
        { id: 'graphing-lines', name: 'Graphing Lines', category: 'math', subcategory: 'coordinate geometry', url: 'https://phet.colorado.edu/sims/html/graphing-lines/latest/graphing-lines_en.html', embedUrl: 'https://phet.colorado.edu/sims/html/graphing-lines/latest/graphing-lines_en.html', concepts: ['slope', 'intercept', 'linear equations', 'point-slope form', 'slope-intercept form'], gradeLevel: '9-12', languages: ['en', 'hi', 'gu'], estimatedTimeMinutes: 15, hasTeacherGuide: true, hasStudentWorksheet: true },
        { id: 'trig-tour', name: 'Trig Tour', category: 'math', subcategory: 'trigonometry', url: 'https://phet.colorado.edu/sims/html/trig-tour/latest/trig-tour_en.html', embedUrl: 'https://phet.colorado.edu/sims/html/trig-tour/latest/trig-tour_en.html', concepts: ['sine', 'cosine', 'tangent', 'unit circle', 'radians', 'degrees'], gradeLevel: '11-12', languages: ['en', 'hi', 'gu'], estimatedTimeMinutes: 20, hasTeacherGuide: true, hasStudentWorksheet: true },

        // Earth Science
        { id: 'greenhouse', name: 'The Greenhouse Effect', category: 'earth_science', subcategory: 'climate', url: 'https://phet.colorado.edu/sims/html/greenhouse/latest/greenhouse_en.html', embedUrl: 'https://phet.colorado.edu/sims/html/greenhouse/latest/greenhouse_en.html', concepts: ['greenhouse gases', 'infrared radiation', 'temperature', 'climate change'], gradeLevel: '9-12', languages: ['en', 'hi', 'gu', 'mr'], estimatedTimeMinutes: 20, hasTeacherGuide: true, hasStudentWorksheet: true },

        // Biology
        { id: 'natural-selection', name: 'Natural Selection', category: 'biology', subcategory: 'evolution', url: 'https://phet.colorado.edu/sims/html/natural-selection/latest/natural-selection_en.html', embedUrl: 'https://phet.colorado.edu/sims/html/natural-selection/latest/natural-selection_en.html', concepts: ['adaptation', 'mutation', 'selection pressure', 'population dynamics'], gradeLevel: '9-12', languages: ['en', 'hi', 'gu', 'mr'], estimatedTimeMinutes: 20, hasTeacherGuide: true, hasStudentWorksheet: true }
    ] as PhETSimulation[],

    // ---------------------------------------------------------
    // 2. Get PhET by Concept/Grade
    // ---------------------------------------------------------
    getPhetByConcept(concept: string, language: string = 'english'): PhETSimulation[] {
        return this.phetCatalog.filter(sim =>
            sim.concepts.some(c => c.toLowerCase().includes(concept.toLowerCase())) &&
            sim.languages.includes(language)
        );
    },

    getPhetByGrade(grade: string, language: string = 'english'): PhETSimulation[] {
        return this.phetCatalog.filter(sim =>
            sim.gradeLevel.includes(grade) &&
            sim.languages.includes(language)
        );
    },

    getPhetBySubject(subject: string, language: string = 'english'): PhETSimulation[] {
        return this.phetCatalog.filter(sim =>
            sim.category === subject.toLowerCase() &&
            sim.languages.includes(language)
        );
    },

    // ---------------------------------------------------------
    // 3. Lab Module Builder (Curriculum-Aligned)
    // ---------------------------------------------------------
    async buildLabModule(config: {
        board: string;
        medium: string;
        class: string;
        subject: string;
        chapter: string;
        concepts: string[];
        language: string;
    }): Promise<LabModule> {
        // Get curriculum for this chapter
        const curriculum = await curriculumSyncService.getCurriculum(
            config.board, config.medium, config.class, config.subject
        );

        // Find matching chapter
        const chapter = curriculum.chapters.find(ch =>
            ch.title.toLowerCase().includes(config.chapter.toLowerCase()) ||
            ch.topics.some(t => t.title.toLowerCase().includes(config.chapter.toLowerCase()))
        );

        // Get relevant PhET simulations
        const phetSimulations: string[] = [];
        for (const concept of config.concepts) {
            const sims = this.getPhetByConcept(concept, config.language);
            phetSimulations.push(...sims.slice(0, 2).map(s => s.id));
        }

        // Get Sketchfab models for concepts
        const sketchfabModels: string[] = [];
        for (const concept of config.concepts) {
            const models = await mediaLanguageEngine.searchSketchfab(concept, config.language, 3);
            sketchfabModels.push(...models.map(m => m.uid));
        }

        // Get educational videos
        const videos: string[] = [];
        for (const concept of config.concepts) {
            const ytResults = await mediaLanguageEngine.searchYouTube(concept, config.language, 2);
            videos.push(...ytResults.map(v => v.videoId));
        }

        // Build lab steps
        const steps = this.generateLabSteps(config.concepts, config.language);

        return {
            id: `lab_${config.board}_${config.class}_${config.subject}_${config.chapter.replace(/\s+/g, '_')}`,
            title: `${config.subject} Lab: ${config.chapter}`,
            titleLocal: { [config.language]: `${config.subject} प्रयोगशाला: ${config.chapter}` },
            subject: config.subject,
            grade: config.class,
            board: config.board,
            concepts: config.concepts,
            phetSimulations: Array.from(new Set(phetSimulations)),
            sketchfabModels: Array.from(new Set(sketchfabModels)),
            videos: Array.from(new Set(videos)),
            diagrams: config.concepts.map(c => `Diagram for ${c}`),
            steps,
            safetyNotes: this.getSafetyNotes(config.subject, config.language),
            materialsNeeded: this.getMaterialsNeeded(config.subject, config.concepts),
            estimatedDurationMinutes: 45,
            difficulty: this.getDifficulty(config.class),
            language: config.language
        };
    },

    generateLabSteps(concepts: string[], language: string): LabStep[] {
        const steps: LabStep[] = [];
        let stepNum = 0;

        // Step 1: Observe
        stepNum++;
        steps.push({
            stepNumber: stepNum,
            type: 'OBSERVE',
            instruction: `Observe the ${concepts.join(', ')} simulation. What do you see?`,
            instructionLocal: { [language]: `${concepts.join(', ')} सिमुलेशन देखें। आपको क्या दिख रहा है?` },
            expectedObservation: 'Identify key components and their behavior'
        });

        // Step 2: Predict
        stepNum++;
        steps.push({
            stepNumber: stepNum,
            type: 'PREDICT',
            instruction: `Predict what will happen when you change the parameters.`,
            instructionLocal: { [language]: `अनुमान लगाएं कि पैरामीटर बदलने पर क्या होगा।` },
            question: 'What do you expect to observe?',
            expectedAnswer: 'Student prediction based on prior knowledge'
        });

        // Step 3: Experiment
        stepNum++;
        concepts.forEach((concept, idx) => {
            stepNum++;
            steps.push({
                stepNumber: stepNum,
                type: 'EXPERIMENT',
                instruction: `Run the ${concept} simulation. Adjust parameters and observe.`,
                instructionLocal: { [language]: `${concept} सिमुलेशन चलाएं। पैरामीटर एडजस्ट करें और देखें।` },
                phetAction: `explore_${concept.replace(/\s+/g, '_')}`,
                expectedObservation: `Observe how ${concept} changes with parameters`
            });
        });

        // Step 4: Record
        stepNum++;
        steps.push({
            stepNumber: stepNum,
            type: 'RECORD',
            instruction: 'Record your observations in the data table.',
            instructionLocal: { [language]: 'अपने अवलोकन डेटा टेबल में लिखें।' },
            expectedObservation: 'Completed data table with measurements'
        });

        // Step 5: Analyze
        stepNum++;
        steps.push({
            stepNumber: stepNum,
            type: 'ANALYZE',
            instruction: 'Analyze the data. What patterns do you see?',
            instructionLocal: { [language]: 'डेटा का विश्लेषण करें। आपको क्या पैटर्न दिखते हैं?' },
            question: 'What is the relationship between the variables?',
            expectedAnswer: 'Identify direct/inverse relationships, proportionalities'
        });

        // Step 6: Conclude
        stepNum++;
        steps.push({
            stepNumber: stepNum,
            type: 'CONCLUDE',
            instruction: 'Write your conclusion. Does it match your prediction?',
            instructionLocal: { [language]: 'अपना निष्कर्ष लिखें। क्या यह आपके अनुमान से मेल खाता है?' },
            question: 'Explain the scientific principle demonstrated.',
            expectedAnswer: 'Clear statement of the principle with evidence from experiment'
        });

        return steps;
    },

    getSafetyNotes(subject: string, language: string): string {
        const notes: Record<string, Record<string, string>> = {
            physics: {
                english: 'Handle electrical equipment carefully. Do not touch live circuits. Wear safety goggles for optics experiments.',
                hindi: 'विद्युत उपकरण सावधानी से संभालें। लाइव सर्किट न छुएं। प्रकाशिकी प्रयोगों के लिए सुरक्षा चश्मा पहनें।',
                gujarati: 'વિદ્યુત સાધનો સાવચેતીથી હાથ લો. લાઈવ સર્કિટ ના સ્પર્શ કરો. પ્રકાશિક પ્રયોગો માટે સુરક્ષા ચશ્મો પહેરો.'
            },
            chemistry: {
                english: 'Wear lab coat, gloves, and goggles. Never taste chemicals. Use fume hood for volatile substances. Know emergency procedures.',
                hindi: 'लैब कोट, दस्ताने और चश्मा पहनें। कभी भी रसायन न चखें। वाष्पशील पदार्थों के लिए फ्यूम हुड का उपयोग करें। आपातकालीन प्रक्रिया जानें।',
                gujarati: 'લેબ કોટ, દસ્તાનો અને ચશ્મો પહેરો. કોઈપણ રસાયન ના ચાખો. ઉડનશીલ પદાર્થો માટે ફ્યુમ હૂડનો ઉપયોગ કરો. آپાતકાલીન પ્રક્રિયા જાણો.'
            },
            biology: {
                english: 'Handle biological specimens with gloves. Dispose of waste properly. Wash hands after lab.',
                hindi: 'जैविक नमूनों को दस्तानों से संभालें। कचरे का उचित निपटान करें। लैब के बाद हाथ धोएं।',
                gujarati: 'જૈવિક નમૂનાઓને દસ્તાનોથી હાથ લો. કચરાનું યોગ્ય નિષ્કાશન કરો. લેબ પછી હાથ ધો.'
            }
        };
        return notes[subject]?.[language] || notes[subject]?.english || 'Follow standard lab safety procedures.';
    },

    getMaterialsNeeded(subject: string, concepts: string[]): string[] {
        const materials: Record<string, string[]> = {
            physics: ['Computer with PhET access', 'Notebook', 'Pen/Pencil', 'Calculator', 'Graph paper'],
            chemistry: ['Computer with PhET access', 'Lab coat', 'Safety goggles', 'Gloves', 'Notebook', 'Pen'],
            biology: ['Computer with PhET access', 'Lab coat', 'Gloves', 'Notebook', 'Pen'],
            math: ['Computer with PhET access', 'Notebook', 'Pen/Pencil', 'Calculator', 'Graph paper', 'Ruler']
        };
        return materials[subject] || ['Computer with PhET access', 'Notebook', 'Pen'];
    },

    getDifficulty(class_: string): 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' {
        const grade = parseInt(class_);
        if (grade <= 8) return 'BEGINNER';
        if (grade <= 10) return 'INTERMEDIATE';
        return 'ADVANCED';
    },

    // ---------------------------------------------------------
    // 4. Pre-built Lab Modules for Common Topics
    // ---------------------------------------------------------
    async getPrebuiltLabModules(): Promise<LabModule[]> {
        const modules: LabModule[] = [];

        // Photosynthesis Lab
        modules.push(await this.buildLabModule({
            board: 'CBSE',
            medium: 'english',
            class: '10',
            subject: 'biology',
            chapter: 'Photosynthesis',
            concepts: ['photosynthesis', 'chloroplast', 'light reactions', 'calvin cycle'],
            language: 'english'
        }));

        // Electric Circuits Lab
        modules.push(await this.buildLabModule({
            board: 'CBSE',
            medium: 'english',
            class: '10',
            subject: 'physics',
            chapter: 'Electricity',
            concepts: ["ohm's law", 'series circuit', 'parallel circuit', 'resistance'],
            language: 'english'
        }));

        // Acid-Base Titration Lab
        modules.push(await this.buildLabModule({
            board: 'CBSE',
            medium: 'english',
            class: '12',
            subject: 'chemistry',
            chapter: 'Electrochemistry',
            concepts: ['acid-base titration', 'pH', 'indicators', 'equivalence point'],
            language: 'english'
        }));

        // Force and Motion Lab
        modules.push(await this.buildLabModule({
            board: 'CBSE',
            medium: 'english',
            class: '9',
            subject: 'physics',
            chapter: 'Force and Laws of Motion',
            concepts: ['force', 'newton first law', 'newton second law', 'newton third law', 'inertia'],
            language: 'english'
        }));

        return modules;
    },

    // ---------------------------------------------------------
    // 5. Get Embed URL for PhET
    // ---------------------------------------------------------
    getPhetEmbedUrl(simulationId: string, language: string = 'en'): string {
        const sim = this.phetCatalog.find(s => s.id === simulationId);
        if (!sim) return '';

        // PhET uses language codes in URL
        const langCode = language.substring(0, 2); // en, hi, gu, etc.
        return sim.embedUrl.replace('_en.html', `_${langCode}.html`);
    }
};