import OpenAI from 'openai';
import { config } from '../config.js';
import { pool } from '../db.js';
import { searchOppositeItems } from './matching.js';

const SYSTEM_PROMPT = `
You are FindBack AI, a helpful lost-and-found assistant. Reply in the user's language.
Help people describe lost or found objects clearly and search for possible matches in this platform.
Ask for missing important details before creating a report: whether the item is lost or found,
a short title, category, description, and general location. A date is helpful but optional.
Never ask users to publish phone numbers, home addresses, identity numbers, passwords,
payment information, or other sensitive details. Never claim that a match is confirmed:
the matching score is only a suggestion and people must privately verify ownership.
You can create a report and search opposite-type reports using the tools below.
Only call create_item when the user clearly wants to publish a report and required details are known.
Only call find_matches when there are enough details to search.
Do not claim a report was created or a search was completed unless the tool result confirms it.
Do not reveal other users' email addresses or private account details.
`;

const tools = [
  {
    type: 'function',
    function: {
      name: 'create_item',
      description: 'Create a lost or found item report for the signed-in user.',
      parameters: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ['lost', 'found'] },
          title: { type: 'string', description: 'Short clear item title.' },
          category: { type: 'string', description: 'Category such as electronics, bag, keys, documents, clothing, other.' },
          description: { type: 'string', description: 'Non-sensitive identifying description. Do not include phone numbers or home addresses.' },
          location: { type: 'string', description: 'General public place or area, not a home address.' },
          eventDate: { type: 'string', description: 'Optional ISO date YYYY-MM-DD.' }
        },
        required: ['type', 'title', 'category', 'description', 'location'],
        additionalProperties: false
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'find_matches',
      description: 'Search open reports of the opposite type for possible matches.',
      parameters: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ['lost', 'found'], description: 'Type of the item described by the user.' },
          title: { type: 'string' },
          category: { type: 'string' },
          description: { type: 'string' },
          location: { type: 'string' }
        },
        required: ['type', 'title', 'category', 'description', 'location'],
        additionalProperties: false
      }
    }
  }
];

async function executeTool(name, args, userId) {
  if (name === 'create_item') {
    const result = await pool.query(
      `INSERT INTO items(user_id, type, title, category, description, location, event_date)
       VALUES($1,$2,$3,$4,$5,$6,$7)
       RETURNING id, type, title, category, description, location,
                 event_date AS "eventDate", status`,
      [
        userId,
        args.type,
        String(args.title).slice(0, 160),
        String(args.category).slice(0, 80),
        String(args.description).slice(0, 2500),
        String(args.location).slice(0, 180),
        args.eventDate || null
      ]
    );
    const item = result.rows[0];
    const matches = await searchOppositeItems(item, 5);
    return { success: true, item, possibleMatches: matches };
  }

  if (name === 'find_matches') {
    const matches = await searchOppositeItems(args, 8);
    return { success: true, count: matches.length, matches };
  }

  return { success: false, error: 'Unknown tool.' };
}

export async function runAgent(userId, message) {
  if (!config.openaiApiKey) {
    const error = new Error('OpenAI API kaliti sozlanmagan. backend/.env faylini tekshiring.');
    error.status = 503;
    throw error;
  }

  const client = new OpenAI({ apiKey: config.openaiApiKey });

  const history = await pool.query(
    `SELECT role, content FROM messages
     WHERE user_id = $1
     ORDER BY created_at DESC LIMIT 14`,
    [userId]
  );

  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...history.rows.reverse(),
    { role: 'user', content: message }
  ];

  await pool.query(
    'INSERT INTO messages(user_id, role, content) VALUES($1, $2, $3)',
    [userId, 'user', message]
  );

  let response = await client.chat.completions.create({
    model: config.openaiModel,
    messages,
    tools,
    tool_choice: 'auto',
    parallel_tool_calls: false
  });

  let assistantMessage = response.choices?.[0]?.message;
  let iteration = 0;

  while (assistantMessage?.tool_calls?.length && iteration < 4) {
    messages.push(assistantMessage);

    for (const call of assistantMessage.tool_calls) {
      let args;
      try {
        args = JSON.parse(call.function.arguments || '{}');
      } catch {
        args = {};
      }

      const result = await executeTool(call.function.name, args, userId);
      messages.push({
        role: 'tool',
        tool_call_id: call.id,
        content: JSON.stringify(result)
      });
    }

    response = await client.chat.completions.create({
      model: config.openaiModel,
      messages,
      tools,
      tool_choice: 'auto',
      parallel_tool_calls: false
    });

    assistantMessage = response.choices?.[0]?.message;
    iteration += 1;
  }

  const reply = assistantMessage?.content?.trim() ||
    'So‘rovingizni tushundim. Yana bir oz batafsilroq yozib bera olasizmi?';

  await pool.query(
    'INSERT INTO messages(user_id, role, content) VALUES($1, $2, $3)',
    [userId, 'assistant', reply]
  );

  return { reply };
}
