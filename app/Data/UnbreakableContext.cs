using Microsoft.EntityFrameworkCore;
using Unbreakable.Models;

namespace Unbreakable.Data;

public class UnbreakableContext : DbContext
{
    public UnbreakableContext(DbContextOptions<UnbreakableContext> options)
        : base(options)
    {
    }

    public DbSet<Message> Messages { get; set; }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        var message = modelBuilder.Entity<Message>();

        // De databank leidt het gesprek zelf af uit de twee namen, in alfabetische
        // volgorde, zodat anna -> bram en bram -> anna hetzelfde gesprek zijn.
        // Een berekende kolom kan de API niet vergeten in te vullen of omzeilen.
        message.Property(m => m.Conversation)
            .HasComputedColumnSql(
                @"LEAST(""Sender"", ""Recipient"") || '|' || GREATEST(""Sender"", ""Recipient"")",
                stored: true);

        // De kern van een one-time pad: een sleutellijn wordt maar EEN keer gebruikt.
        // Afzender en ontvanger delen hetzelfde codeboek, dus de lijn is uniek per
        // gesprek en in beide richtingen. De filter laat de oude voorbeeldberichten
        // staan: die hebben lijn 0, dus geen codeboeklijn, dus niets om te hergebruiken.
        message.HasIndex(m => new { m.Conversation, m.KeyLine })
            .IsUnique()
            .HasFilter(@"""KeyLine"" > 0")
            .HasDatabaseName("IX_Messages_Conversation_KeyLine");
    }
}
