namespace Nihasdesk.Modules.Contacts.Contracts;

/// <summary>
/// One module's part of merging two contacts of the same person (ADR 0035). Contacts calls every registered
/// step, so it needs no reference to the modules that store a contact ID. Both IDs are contacts of the
/// current workspace (checked by Contacts first); a step works through its tenant-scoped context only
/// (CLAUDE.md rule 1).
/// </summary>
public interface IContactMergeStep
{
    /// <summary>
    /// Before anything moves: an error code (e.g. <c>customer.merge_same_channel</c>) when this module can't
    /// take <paramref name="mergedId"/>'s rows into <paramref name="keptId"/>; null when it can.
    /// </summary>
    Task<string?> CheckAsync(Guid keptId, Guid mergedId, CancellationToken cancellationToken);

    /// <summary>Moves the module's rows from <paramref name="mergedId"/> to <paramref name="keptId"/>; running it again does no harm.</summary>
    Task MoveAsync(Guid keptId, Guid mergedId, CancellationToken cancellationToken);
}
