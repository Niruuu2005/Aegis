/**
 * Lab ticketing adapter — assigns LAB-NNNN external_ticket_id.
 */
let seq = 1000;

async function createTicket({ client, findingId, title, summary }) {
  seq += 1;
  const externalId = `LAB-${seq}`;
  const res = await client.query(
    `INSERT INTO remediation_tasks (
       finding_id, status, external_ticket_id, comments, created_at, updated_at
     ) VALUES ($1, 'open', $2, $3, now(), now())
     RETURNING *`,
    [findingId, externalId, summary || title || `Remediate ${findingId}`]
  );
  return res.rows[0];
}

module.exports = {
  createTicket
};
