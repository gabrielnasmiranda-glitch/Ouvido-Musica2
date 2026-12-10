// Reprodução de piano acústico usando os samples Salamander e Tone.Sampler.
const Som = (function () {
  const NOTAS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const ARQUIVOS_SAMPLES = {
    C2: "C2.mp3",
    "D#2": "Ds2.mp3",
    "F#2": "Fs2.mp3",
    A2: "A2.mp3",
    C3: "C3.mp3",
    "D#3": "Ds3.mp3",
    "F#3": "Fs3.mp3",
    A3: "A3.mp3",
    C4: "C4.mp3",
    "D#4": "Ds4.mp3",
    "F#4": "Fs4.mp3",
    A4: "A4.mp3",
    C5: "C5.mp3",
    "D#5": "Ds5.mp3",
    "F#5": "Fs5.mp3",
    A5: "A5.mp3",
    C6: "C6.mp3",
  };
  const ARQUIVOS_VIOLAO = {
    E2: "guitar_LowEstring1.mp3",
    A2: "guitar_Astring.mp3",
    D3: "guitar_Dstring.mp3",
    G3: "guitar_Gstring.mp3",
    B3: "guitar_Bstring.mp3",
    E4: "guitar_highEstring.mp3",
  };
  const INSTRUMENTOS = [
    { id: "piano", nome: "🎹 Piano acústico" },
    { id: "violao", nome: "🎸 Violão acústico" },
  ];
  const DURACAO_NOTA = 1.4;
  const INTERVALO_SEQUENCIA = 0.8;

  let instrumentoAtual = "piano";
  const limiter = new Tone.Limiter(-1).toDestination();
  const samplers = {
    piano: new Tone.Sampler({
      urls: ARQUIVOS_SAMPLES,
      baseUrl: "./audio/salamander/",
      release: 0.6,
    }).connect(limiter),
    violao: new Tone.Sampler({
      urls: ARQUIVOS_VIOLAO,
      baseUrl: "./audio/berklee/",
      release: 0.6,
    }).connect(limiter),
  };
  samplers.piano.volume.value = 6;
  samplers.violao.volume.value = 6;

  const carregamento = Tone.loaded();
  carregamento.catch((erro) => {
    console.error("Não foi possível carregar os samples dos instrumentos:", erro);
  });

  function nomeNota(midi) {
    return NOTAS[midi % 12] + (Math.floor(midi / 12) - 1);
  }

  function definirInstrumento(id) {
    if (Object.prototype.hasOwnProperty.call(samplers, id)) instrumentoAtual = id;
    return instrumentoAtual;
  }

  async function tocar(midis, modo) {
    if (!Array.isArray(midis) || midis.length === 0 || !midis.every(
      (midi) => Number.isInteger(midi) && midi >= 0 && midi <= 127
    )) {
      throw new TypeError("A reprodução requer uma lista não vazia de notas MIDI válidas.");
    }
    if (modo !== "junto" && modo !== "sequencia") {
      throw new TypeError("Modo de reprodução inválido.");
    }

    const notas = midis.map(nomeNota);
    await Tone.start();
    await carregamento;

    const sampler = samplers[instrumentoAtual];
    const inicio = Tone.now() + 0.05;
    if (modo === "junto") {
      const velocidade = Math.min(1, 0.95 / Math.sqrt(notas.length));
      sampler.triggerAttackRelease(notas, DURACAO_NOTA, inicio, velocidade);
      return;
    }

    notas.forEach((nota, indice) => {
      sampler.triggerAttackRelease(
        nota,
        DURACAO_NOTA,
        inicio + indice * INTERVALO_SEQUENCIA,
        0.95
      );
    });
  }

  return {
    tocar: tocar,
    definirInstrumento: definirInstrumento,
    instrumentoAtual: function () { return instrumentoAtual; },
    instrumentos: INSTRUMENTOS,
  };
})();
