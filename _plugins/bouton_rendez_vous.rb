# {% bouton_rendez_vous [classes] [| court] %}
#   classes : ajoutées à « button bt-prise-rdv » (is-primary, sauf avec is-white) ;
#   court : le libellé court, « Rendez-vous », pour l'en-tête pour téléphone
#           (_includes/entete-telephone.html), qui n'existe que sous 769 px.
#           Sans lui, le bouton rend exactement ce qu'il rendait.
class BoutonRendezVousTag < Liquid::Tag
  def initialize(tag_name, input, tokens)
	super
	@input = input
  end

  def render(context)
	  
	extra_classes = 'is-primary'
	libelle = 'Prendre un rendez-vous'
	if !@input.empty?
		input_split = split_params(@input)
		if input_split[1] && input_split[1].strip == 'court'
			libelle = 'Rendez-vous'
		end
		extra_classes_array = input_split[0].strip.split(" ")
		if !extra_classes_array.include? 'is-white'
			extra_classes_array.push('is-primary')
		end
		
    	extra_classes = extra_classes_array.join(' ')
	end

	# Un lien vers l'aiguillage du rendez-vous : il marche sans script.
	href = context.environments.first["site"]["baseurl"].to_s + "/rendez-vous.html"
	default_classes = "button bt-prise-rdv"
	
	# Write the output HTML string
	output = '<a class="' + default_classes + ' ' + extra_classes + '" '
	output += 'href="' + href + '" '
	output += 'data-track="bt_prise_rdv" '
	output += '>'
	output += libelle
	output += '</a>'

	# Render it on the page by returning it
	return output;
  end
  
	def split_params(params)
		params.split("|")
	end
end

Liquid::Template.register_tag('bouton_rendez_vous', BoutonRendezVousTag)