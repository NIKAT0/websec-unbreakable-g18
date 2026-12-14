using System.ComponentModel.DataAnnotations;

namespace Unbreakable.Models;

public class Message
{
    // Het codeboek telt 50 lijnen: tr -dc ... | fold -w 40 | head -n 50.
    public const int CodebookLines = 50;

    public int Id { get; set; }

    [Required]
    [StringLength(40, MinimumLength = 2)]
    [Display(Name = "Van")]
    public string Sender { get; set; }

    [Required]
    [StringLength(40, MinimumLength = 2)]
    [Display(Name = "Aan")]
    public string Recipient { get; set; }

    [Required]
    [StringLength(100)]
    [Display(Name = "Onderwerp")]
    public string Subject { get; set; }

    [Required]
    [StringLength(2000)]
    [Display(Name = "Bericht")]
    public string Body { get; set; }

    [Display(Name = "Lijn in het codeboek")]
    [Range(1, CodebookLines)]
    public int KeyLine { get; set; }

    // Welk gesprek dit bericht hoort bij, als twee namen op alfabetische
    // volgorde: "anna|bram" voor beide richtingen. De databank berekent deze
    // kolom zelf (zie UnbreakableContext), zodat code die ze vergeet in te
    // vullen niet kan bestaan. Ze draagt de unieke index die een codeboeklijn
    // maar een keer laat gebruiken.
    [StringLength(81)]
    [Display(Name = "Gesprek")]
    public string Conversation { get; private set; }

    [StringLength(64)]
    [Display(Name = "HMAC-SHA256")]
    public string Mac { get; set; }

    [Display(Name = "Verzonden")]
    public DateTime SentAt { get; set; }
}
