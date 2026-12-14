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
  const notasAtivas = new Map(
    Object.values(samplers).map((sampler) => [sampler, new Set()])
  );
  const sintetizadorEfeitos = new Tone.Synth({
    oscillator: { type: "sine" },
    envelope: { attack: 0.005, decay: 0.12, sustain: 0, release: 0.02 },
  }).connect(limiter);
  sintetizadorEfeitos.volume.value = -18;
  samplers.piano.volume.value = 6;
  samplers.violao.volume.value = 6;

  let reproducaoAtual = 0;
  const temporizadores = new Set();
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

  function parar() {
    reproducaoAtual++;
    temporizadores.forEach((temporizador) => window.clearTimeout(temporizador));
    temporizadores.clear();

    const agora = Tone.immediate();
    Object.values(samplers).forEach((sampler) => {
      const releaseOriginal = sampler.release;
      sampler.release = 0.01;
      notasAtivas.get(sampler).forEach((nota) => sampler.triggerRelease(nota, agora));
      notasAtivas.get(sampler).clear();
      sampler.release = releaseOriginal;
    });
    sintetizadorEfeitos.triggerRelease(agora);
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

    parar();
    const idReproducao = reproducaoAtual;
    const notas = midis.map(nomeNota);
    await Tone.start();
    await carregamento;
    if (idReproducao !== reproducaoAtual) return;

    const sampler = samplers[instrumentoAtual];
    const notasDoSampler = notasAtivas.get(sampler);
    const atacar = (notas, instante, velocidade) => {
      const releaseOriginal = sampler.release;
      sampler.release = 0.01;
      try {
        sampler.triggerAttack(notas, instante, velocidade);
      } finally {
        sampler.release = releaseOriginal;
      }
    };
    const agendarLiberacao = (nota) => {
      const temporizador = window.setTimeout(() => {
        temporizadores.delete(temporizador);
        if (idReproducao !== reproducaoAtual) return;
        sampler.triggerRelease(nota, Tone.immediate());
        notasDoSampler.delete(nota);
      }, DURACAO_NOTA * 1000);
      temporizadores.add(temporizador);
    };

    if (modo === "junto") {
      const velocidade = Math.min(1, 0.95 / Math.sqrt(notas.length));
      notas.forEach((nota) => notasDoSampler.add(nota));
      atacar(notas, Tone.now() + 0.01, velocidade);
      notas.forEach(agendarLiberacao);
      return;
    }

    notas.forEach((nota, indice) => {
      const tocarNota = () => {
        if (idReproducao !== reproducaoAtual) return;
        notasDoSampler.add(nota);
        atacar(nota, Tone.now() + 0.01, 0.95);
        agendarLiberacao(nota);
      };

      if (indice === 0) {
        tocarNota();
        return;
      }

      const temporizador = window.setTimeout(() => {
        temporizadores.delete(temporizador);
        tocarNota();
      }, indice * INTERVALO_SEQUENCIA * 1000);
      temporizadores.add(temporizador);
    });
  }

  async function tocarFeedback(acertou) {
    parar();
    const idReproducao = reproducaoAtual;
    await Tone.start();
    if (idReproducao !== reproducaoAtual) return;

    const notas = acertou
      ? { sequencia: ["C5", "G5"], velocidade: 0.7 }
      : { sequencia: ["E4", "C4"], velocidade: 0.45 };
    const inicio = Tone.now();
    notas.sequencia.forEach((nota, indice) => {
      sintetizadorEfeitos.triggerAttackRelease(
        nota,
        "32n",
        inicio + indice * 0.12,
        notas.velocidade
      );
    });
  }

  return {
    tocar: tocar,
    parar: parar,
    tocarFeedback: tocarFeedback,
    definirInstrumento: definirInstrumento,
    instrumentoAtual: function () { return instrumentoAtual; },
    instrumentos: INSTRUMENTOS,
  };
})();
