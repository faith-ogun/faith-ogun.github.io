// The four research themes, shared by the Home and Research prototypes.
// Each theme: an illustration (1200 px square) and three labelled points on it:
// label, the point, where its leader line ends, and which side the text sits on.
export type Pt = [string, number, number, number, number, 'l' | 'r'];
export const elbow = ([, px, py, lx, ly, side]: Pt) => `${px},${py} ${side === 'r' ? px + Math.abs(ly - py) : px - Math.abs(ly - py)},${ly} ${lx},${ly}`;
// A theme can end with one link to something Faith has built.
export type Theme = { title: string; img: string; desc: string; pts: Pt[]; more?: { lead: string; href: string; label: string } };
export const themes: Theme[] = [
  { title: 'Non-coding driver mutations', img: '/assets/home/themes/theme-1.webp', desc: 'The 98% of the genome that does not code for protein, searched for regulatory mutations that drive breast cancer, in more than 5,000 whole genomes from TCGA and ICGC.', pts: [['Enhancer', 353, 460, 4, 248, 'l'], ['Changed base', 567, 565, 1144, 377, 'r'], ['Promoter', 612, 698, 1144, 919, 'r']] as Pt[] },
  { title: 'Deep learning for genomics', img: '/assets/home/themes/theme-2.webp', desc: 'CNNs, GNNs, MLPs and hidden Markov models that predict chromatin accessibility and rank candidate driver mutations from multi-omics data.', pts: [['Input tracks', 849, 250, 425, 184, 'l'], ['Genomic position', 576, 631, 162, 437, 'l'], ['Convolution window', 712, 535, 995, 743, 'r']] as Pt[] },
  { title: '3D regulatory mapping', img: '/assets/home/themes/theme-3.webp', desc: 'Regulatory maps specific to breast tissue, built from single-cell ATAC-seq, spatial transcriptomics and ENCODE regulatory elements.', pts: [['Duct lining', 475, 384, 0, 223, 'l'], ['Cell nucleus', 263, 638, 0, 832, 'l'], ['Sampling spot', 838, 472, 1150, 306, 'r']] as Pt[] },
  { title: 'Surgical robotics and embedded AI', img: '/assets/home/themes/theme-4.webp', desc: 'Machine learning in the operating theatre: Arduino and ESP32 prototypes, and robot-assisted endomicroscopy at the Hamlyn Centre, Imperial, keeping a probe in focus so a surgeon can read cells at the tumour margin.', pts: [['Outer sheath', 203, 193, 592, 130, 'r'], ['Optical fibres', 399, 442, 70, 654, 'l'], ['Probe tip', 1007, 953, 514, 1057, 'l']] as Pt[], more: { lead: 'My own build, separate from the PhD:', href: '/projects/puncture/', label: 'Puncture, a case study' } },
];
