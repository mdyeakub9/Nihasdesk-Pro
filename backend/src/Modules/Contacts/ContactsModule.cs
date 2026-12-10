using FluentValidation;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Nihasdesk.Infrastructure.Modules;
using Nihasdesk.Infrastructure.Persistence;
using Nihasdesk.Modules.Contacts.Contracts;
using Nihasdesk.Modules.Contacts.Features.ContactDetails;
using Nihasdesk.Modules.Contacts.Features.Customers;
using Nihasdesk.Modules.Contacts.Features.CustomStatuses;
using Nihasdesk.Modules.Contacts.Features.Leads;
using Nihasdesk.Modules.Contacts.Features.Tags;
using Nihasdesk.Modules.Contacts.Infrastructure;

namespace Nihasdesk.Modules.Contacts;

public sealed class ContactsModule : IModule
{
    public string Name => ContactsDbContext.Schema;

    public void AddServices(IServiceCollection services, IConfiguration configuration)
    {
        services.AddModuleDbContext<ContactsDbContext>(configuration, ContactsDbContext.Schema);
        services.AddScoped<IContactDirectory, ContactDirectory>();
        services.AddScoped<IContactProfile, ContactProfiles>();
        services.AddScoped<IContactInterest, ContactInterests>();
        services.AddScoped<IContactLead, ContactLeads>();
        services.AddScoped<ICustomerOrderStats, ContactOrderStats>();
        services.AddScoped<IValidator<UpdateContactRequest>, UpdateContactValidator>();

        services.AddScoped<LeadsHandler>();
        services.AddScoped<IValidator<ListLeadsQuery>, ListLeadsValidator>();
        services.AddScoped<IValidator<SetLeadStatusRequest>, SetLeadStatusValidator>();
        services.AddScoped<IValidator<SetLeadOwnerRequest>, SetLeadOwnerValidator>();
        services.AddScoped<IValidator<SetFollowUpRequest>, SetFollowUpValidator>();
        services.AddScoped<IValidator<SetLeadTagsRequest>, SetLeadTagsValidator>();
        services.AddScoped<IValidator<BulkLeadsRequest>, BulkLeadsValidator>();
        services.AddScoped<IValidator<TagRequest>, TagValidator>();
        services.AddScoped<IValidator<CreateLeadStatusRequest>, CreateLeadStatusValidator>();
        services.AddScoped<IValidator<UpdateLeadStatusRequest>, UpdateLeadStatusValidator>();
        services.AddScoped<IValidator<ReorderLeadStatusesRequest>, ReorderLeadStatusesValidator>();

        services.AddScoped<CustomersHandler>();
        services.AddScoped<IValidator<ListCustomersQuery>, ListCustomersValidator>();
        services.AddScoped<ContactMergeHandler>();
        services.AddScoped<IValidator<MergeContactRequest>, MergeContactValidator>();
        services.AddScoped<IValidator<DismissDuplicateRequest>, DismissDuplicateValidator>();
    }

    public void MapEndpoints(IEndpointRouteBuilder endpoints)
    {
        ContactEndpoints.Map(endpoints);
        LeadEndpoints.Map(endpoints);
        CustomerEndpoints.Map(endpoints);
        TagEndpoints.Map(endpoints);
        CustomStatusEndpoints.Map(endpoints);
    }
}
