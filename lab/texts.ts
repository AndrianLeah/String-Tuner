import type { Strength, TuningId } from './takes'

const en = {
	title: 'Guitar recordings for String Tuner',
	intro:
		'About ten minutes: each string on its own, softly, normally and hard, in three tunings. Each take starts by itself when you pluck and lasts 4 seconds. Put the phone where you would keep it to tune. Everything stays on this phone until you save it.',
	start: 'Start',
	resume: 'Carry on',
	pause: 'Pause',
	again: 'Do the last one again',
	skip: 'Skip this tuning',
	save: 'Save the recordings',
	clear: 'Delete everything',
	clearSure: 'Tap again to delete everything',
	tuning: {
		standard: 'Standard tuning: tune the guitar first',
		capo2: 'Capo on the 2nd fret, nothing else changed',
		'half-down': 'No capo, every string half a tone lower',
	} satisfies Record<TuningId, string>,
	string: (n: number) => `String ${n}`,
	thickest: 'the thickest',
	thinnest: 'the thinnest',
	strength: { soft: 'Softly', normal: 'Normally', hard: 'Hard' } satisfies Record<Strength, string>,
	mute: 'Mute the strings…',
	ready: 'Pluck it once and let it ring',
	recording: 'Recording: let it ring',
	count: (done: number, all: number) => `${done} of ${all} recorded`,
	done: 'That is all of them. Thank you! Now save the recordings and send the file.',
	saved: 'Saved in the phone’s downloads.',
	noMic: 'The microphone did not start. Allow it for this page and try again.',
	noStore: 'This take could not be kept: is the phone full, or the page in a private window?',
}

const it: typeof en = {
	title: 'Registrazioni di chitarra per String Tuner',
	intro:
		'Circa dieci minuti: ogni corda da sola, piano, normale e forte, in tre accordature. Ogni registrazione parte da sola quando pizzichi e dura 4 secondi. Metti il telefono dove lo terresti per accordare. Tutto resta su questo telefono finché non lo salvi.',
	start: 'Inizia',
	resume: 'Continua',
	pause: 'Pausa',
	again: 'Rifai l’ultima',
	skip: 'Salta questa accordatura',
	save: 'Salva le registrazioni',
	clear: 'Cancella tutto',
	clearSure: 'Tocca ancora per cancellare tutto',
	tuning: {
		standard: 'Accordatura standard: prima accorda la chitarra',
		capo2: 'Capotasto al 2° tasto, senza cambiare altro',
		'half-down': 'Senza capotasto, ogni corda mezzo tono più bassa',
	},
	string: (n) => `Corda ${n}`,
	thickest: 'la più grossa',
	thinnest: 'la più sottile',
	strength: { soft: 'Piano', normal: 'Normale', hard: 'Forte' },
	mute: 'Ferma le corde…',
	ready: 'Pizzicala una volta e lasciala suonare',
	recording: 'Registro: lasciala suonare',
	count: (done, all) => `${done} di ${all} registrate`,
	done: 'Sono tutte. Grazie! Ora salva le registrazioni e manda il file.',
	saved: 'Salvate nei download del telefono.',
	noMic: 'Il microfono non si è avviato. Consentilo per questa pagina e riprova.',
	noStore:
		'Questa registrazione non è stata conservata: il telefono è pieno, o la pagina è in una finestra privata?',
}

export const language = navigator.language?.startsWith('it') ? 'it' : 'en'
export const texts = language === 'it' ? it : en
