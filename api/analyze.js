export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { text, imageBase64, imageType } = req.body;
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'API key not configured' });

  const systemInstruction = `당신은 한국 광고 소재의 리스크를 검토하는 전문가입니다.
입력된 광고 소재를 아래 3가지 항목으로 분석하세요.
반드시 JSON 형식으로만 응답하세요. 마크다운 없이 순수 JSON만 출력하세요.

분석 기준:
1. 역사_민감도: 5.18, 4.3, 6.25, 세월호 등 역사적 사건/기념일 연관성, 계엄·군사·탱크 등 역사적 사건 연상 표현, 정치적 편향
2. 젠더_표현: 성역할 고정관념(세탁·가사=여성), 특정 성별 비하, 외모·신체 관련 표현, 혐오로 읽힐 수 있는 기호나 문구
3. 사회적_감수성: 불륜·도박·음주 등 통념 위반, 특정 계층·지역·세대 자극, 현재 논란 중인 사회 키워드, 이미지의 자극적 연출

level: "safe" | "warning" | "danger"

{
  "overall": "safe|warning|danger",
  "overall_comment": "한 줄 종합 의견 (구체적으로)",
  "items": [
    {"category": "역사 민감도", "level": "safe|warning|danger", "reason": "구체적 이유 1~2문장"},
    {"category": "젠더 표현", "level": "safe|warning|danger", "reason": "구체적 이유 1~2문장"},
    {"category": "사회적 감수성", "level": "safe|warning|danger", "reason": "구체적 이유 1~2문장"}
  ]
}`;

  const parts = [];
  if (imageBase64) {
    parts.push({ inlineData: { mimeType: imageType || 'image/jpeg', data: imageBase64 } });
  }
  let userText = '아래 광고 소재를 검토해주세요.\n';
  if (text) userText += `광고 카피: "${text}"\n`;
  if (imageBase64) userText += '첨부된 이미지도 함께 분석해주세요.\n';
  parts.push({ text: userText });

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [{ role: 'user', parts }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 1000 }
        })
      }
    );

    const data = await response.json();
    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const clean = raw.replace(/```json|```/g, '').trim();
    const result = JSON.parse(clean);
    res.status(200).json(result);
  } catch (e) {
    res.status(500).json({ error: '분석 중 오류가 발생했습니다.' });
  }
}
