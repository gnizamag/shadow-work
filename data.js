(function (globalScope) {
  'use strict';

  const SHADOW_WORK_DATA = {
    meta: {
      title: 'Shadow Work',
      subtitle: 'Guía de introspección personal',
      specialist: 'Lic. Andrea Fernández Mendoza',
      organization: 'Equipo Cognittiva Psicología Integral',
      intro:
        'Proceso para explorar las partes de ti que suelen quedar ocultas—emociones, patrones, heridas y miedos—para reconocerlas, integrarlas y transformar tu manera de relacionarte contigo y con los demás. Es un trabajo honesto y profundo que busca aumentar tu autoconciencia y abrir espacio para el cambio real.',
      totalQuestions: 38,
    },
    sections: [
      {
        id: 's1',
        number: 1,
        title: 'Identificar la sombra',
        subtitle: 'Lo que niego, reprimo o proyecto',
        accent: '#8C6D5A',
        icon: 'mirror',
        questions: [
          {
            id: 's1_q1',
            number: 1,
            text: '¿Qué rasgos, actitudes o emociones me resultan insoportables ver en los demás?',
          },
          {
            id: 's1_q2',
            number: 2,
            text: '¿Qué partes de mí me avergüenzan o intento esconder?',
          },
          {
            id: 's1_q3',
            number: 3,
            text: '¿Qué me cuesta aceptar de mi pasado o de mi manera de reaccionar?',
          },
          {
            id: 's1_q4',
            number: 4,
            text: '¿Qué etiquetas o juicios suelo poner a los demás que podrían reflejar algo mío?',
          },
          {
            id: 's1_q5',
            number: 5,
            text: '¿Qué facetas de mí misma solo dejo salir cuando estoy sola o con ciertas personas?',
          },
          {
            id: 's1_q6',
            number: 6,
            text: '¿Qué necesito que los demás no vean para sentirme “segura” o “digna”?',
          },
          {
            id: 's1_q7',
            number: 7,
            text: '¿Qué temas evito a toda costa porque me hacen sentir incómoda o culpable?',
          },
        ],
      },
      {
        id: 's2',
        number: 2,
        title: 'Explorar el origen y la función',
        subtitle: 'De dónde viene y para qué sirvió',
        accent: '#6F7D6B',
        icon: 'roots',
        questions: [
          {
            id: 's2_q1',
            number: 8,
            text: '¿Cuándo aprendí que esa parte de mí era “mala”, “demasiado” o “inaceptable”?',
          },
          {
            id: 's2_q2',
            number: 9,
            text: '¿Qué necesitaba proteger o evitar cuando empecé a reprimir eso?',
          },
          {
            id: 's2_q3',
            number: 10,
            text: '¿De quién heredé esa voz crítica que juzga esa parte de mí?',
          },
          {
            id: 's2_q4',
            number: 11,
            text: '¿Cómo me ayudó esa sombra a sobrevivir o adaptarme en su momento?',
          },
          {
            id: 's2_q5',
            number: 12,
            text: '¿Qué me pasa en el cuerpo cuando reconozco esa parte?',
          },
          {
            id: 's2_q6',
            number: 13,
            text: '¿Cómo reacciona mi entorno cuando muestro mis emociones más intensas o contradictorias?',
          },
          {
            id: 's2_q7',
            number: 14,
            text: '¿Qué ganancia obtengo (aunque sea inconsciente) al mantener esa parte escondida?',
          },
        ],
      },
      {
        id: 's3',
        number: 3,
        title: 'Confrontar la sombra con honestidad',
        subtitle: 'Mirar sin máscaras ni juicios',
        accent: '#9A6B62',
        icon: 'candle',
        questions: [
          {
            id: 's3_q1',
            number: 15,
            text: '¿Qué parte de mí lastima a otros, aunque no quiera admitirlo?',
          },
          {
            id: 's3_q2',
            number: 16,
            text: '¿Qué placer o alivio secreto siento en cosas que juzgo como “incorrectas”?',
          },
          {
            id: 's3_q3',
            number: 17,
            text: '¿Qué me da miedo que descubran sobre mí?',
          },
          {
            id: 's3_q4',
            number: 18,
            text: '¿Qué me niego a perdonarme todavía?',
          },
          {
            id: 's3_q5',
            number: 19,
            text: '¿Qué parte de mí busca controlar o manipular para no sentir vulnerabilidad?',
          },
          {
            id: 's3_q6',
            number: 20,
            text: '¿Qué tanto dependo de la aprobación o del rechazo para definir mi valor?',
          },
          {
            id: 's3_q7',
            number: 21,
            text: '¿Qué emociones me cuesta más sostener sin huir o justificarme?',
          },
        ],
      },
      {
        id: 's4',
        number: 4,
        title: 'Escuchar a la sombra',
        subtitle: 'Lo que esa parte intenta decirte',
        accent: '#6E7A8A',
        icon: 'wave',
        questions: [
          {
            id: 's4_q1',
            number: 22,
            text: 'Si esa parte “oscura” pudiera hablarme, ¿qué me diría?',
          },
          {
            id: 's4_q2',
            number: 23,
            text: '¿Qué necesita esa parte de mí para sentirse vista y segura?',
          },
          {
            id: 's4_q3',
            number: 24,
            text: '¿Qué emociones me pide que deje de reprimir?',
          },
          {
            id: 's4_q4',
            number: 25,
            text: '¿Qué límites o necesidades he estado ignorando por miedo al conflicto?',
          },
          {
            id: 's4_q5',
            number: 26,
            text: '¿Qué intento comunicar cuando reacciono con ira, celos o envidia?',
          },
          {
            id: 's4_q6',
            number: 27,
            text: '¿Qué desea profundamente esa parte que he mantenido en silencio?',
          },
        ],
      },
      {
        id: 's5',
        number: 5,
        title: 'Integrar y transformar',
        subtitle: 'Vivir desde la totalidad',
        accent: '#5B7A67',
        icon: 'seedling',
        questions: [
          {
            id: 's5_q1',
            number: 28,
            text: '¿Qué cualidades valiosas hay detrás de mis “defectos”?',
            hint: 'ej. mi enojo → sentido de justicia',
          },
          {
            id: 's5_q2',
            number: 29,
            text: '¿Qué nuevas formas tengo de expresar esa energía reprimida sin dañar ni reprimir?',
          },
          {
            id: 's5_q3',
            number: 30,
            text: '¿Qué puedo agradecerle a mi sombra por haberme enseñado o protegido?',
          },
          {
            id: 's5_q4',
            number: 31,
            text: '¿Cómo puedo dejar espacio en mi vida para esa parte sin dejar que me domine?',
          },
          {
            id: 's5_q5',
            number: 32,
            text: '¿Cómo se vería una versión mía completa, sin negar lo oscuro ni lo luminoso?',
          },
          {
            id: 's5_q6',
            number: 33,
            text: '¿Qué significa para mí vivir desde la totalidad, no desde la perfección?',
          },
        ],
      },
      {
        id: 's6',
        number: 6,
        title: 'Cierre y reflexión continua',
        subtitle: 'Reconocer tu camino y compromiso',
        accent: '#7D6E83',
        icon: 'eclipse',
        questions: [
          {
            id: 's6_q1',
            number: 34,
            text: '¿Qué cambió en mi relación conmigo desde que empecé este proceso?',
          },
          {
            id: 's6_q2',
            number: 35,
            text: '¿Qué parte de mí se siente más libre ahora?',
          },
          {
            id: 's6_q3',
            number: 36,
            text: '¿Qué resistencias sigo sintiendo, y qué me dicen sobre lo que aún debo mirar?',
          },
          {
            id: 's6_q4',
            number: 37,
            text: '¿Qué símbolos, sueños o patrones aparecieron desde que trabajo en mi sombra?',
          },
          {
            id: 's6_q5',
            number: 38,
            text: '¿Qué compromiso quiero hacer conmigo para seguir integrando sin miedo?',
          },
        ],
      },
    ],
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SHADOW_WORK_DATA;
  } else {
    globalScope.SHADOW_WORK_DATA = SHADOW_WORK_DATA;
  }
})(typeof window !== 'undefined' ? window : globalThis);
