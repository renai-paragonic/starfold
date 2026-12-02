using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using starfold_mobile.Data;

namespace starfold_mobile.Controllers;

// /bot: Paraclete's chat commands. Paraclete shares this SQLite file: it
// rewrites builtin_commands from its code at every startup, and custom
// commands (!addcmd) live in its commands table. Both tables are the bot's,
// so they're read with plain SQL, outside EF's model and migrations.
[Route("bot")]
public class BotController(EzraDbContext db) : Controller
{
    // Usage is null for a custom command; Text is its response.
    public record Command(string Name, string? Usage, string Text, string Permission, int CooldownS);

    [HttpGet("")]
    public async Task<IActionResult> Index()
    {
        // Until the bot has started once on this database, there's nothing to list.
        var ready = (await db.Database.SqlQueryRaw<int>(
            "SELECT COUNT(*) AS Value FROM sqlite_master WHERE type = 'table' AND name = 'builtin_commands'").ToListAsync()).Single() == 1;
        List<Command>? commands = null;
        if (ready)
        {
            commands = await db.Database.SqlQueryRaw<Command>("""
                SELECT name AS Name, usage AS Usage, description AS Text, permission AS Permission, cooldown_s AS CooldownS
                FROM builtin_commands
                UNION ALL
                SELECT name, NULL, response, permission, cooldown_s FROM commands WHERE enabled = 1
                ORDER BY Name
                """).ToListAsync();
        }
        return View(commands);
    }
}
